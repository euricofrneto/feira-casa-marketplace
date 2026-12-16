'use server';
import 'server-only';

// Importação WordPress (WooCommerce + Dokan) -> Supabase.
//
// Modelo do WordPress usado aqui (padrão WooCommerce + Dokan, sem tabela
// própria de vínculo vendedor-produto — o Dokan usa o post_author padrão do
// WordPress pra isso):
//   wp_users / wp_usermeta        -> feirantes (vendedores Dokan)
//     - wp_capabilities (serializado) contém "seller" pra vendedor Dokan
//     - dokan_profile_settings (serializado) guarda nome da loja, telefone,
//       endereço, redes sociais, etc.
//   wp_posts (post_type='product') / wp_postmeta -> produtos WooCommerce
//     - post_author = ID do vendedor Dokan (wp_users.ID)
//     - _price/_regular_price/_sale_price/_sku/_stock/_stock_status
//     - _thumbnail_id aponta pra outro wp_posts (post_type='attachment'),
//       cujo campo guid é a URL da imagem
//
// Nada aqui escreve no Supabase sem passar primeiro pela tela de preview —
// isto lê dados reais de produção, então o admin decide o que entra.

import { unserialize } from 'php-serialize';
import { getWpPool, testWpConnection, getWpDbConfig, saveWpDbConfig, type WpDbConfig } from '@/lib/wp_db';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { uploadImageAction } from '@/actions/upload';

export async function getWpDbConfigAction(): Promise<{ success: boolean; config?: WpDbConfig; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const config = await getWpDbConfig();
  return { success: true, config: config ?? undefined };
}

export async function saveWpDbConfigAction(config: WpDbConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  if (!config.host || !config.user || !config.password || !config.database) {
    return { success: false, error: 'Preencha host, usuário, senha e nome do banco.' };
  }

  const { error } = await saveWpDbConfig(config);
  if (error) return { success: false, error };
  return { success: true };
}

// Teto de segurança pra não trazer um catálogo inteiro numa única chamada.
const PRODUCTS_FETCH_CAP = 2000;

// Baixa a imagem original do WordPress e sobe pro nosso Storage — o produto
// fica "pronto" de verdade, sem depender do WordPress continuar no ar depois
// da migração. Se o download falhar por qualquer motivo, cai de volta pra
// URL original do WordPress em vez de travar a importação desse produto.
async function copyImageToStorage(wpImageUrl: string | null, productId: number | string): Promise<string | null> {
  if (!wpImageUrl) return null;
  try {
    const res = await fetch(wpImageUrl);
    if (!res.ok) return wpImageUrl;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return wpImageUrl;
    const buffer = Buffer.from(await res.arrayBuffer());
    const ext = contentType.split('/')[1]?.split(';')[0] || 'jpg';
    const base64 = `data:${contentType};base64,${buffer.toString('base64')}`;

    const upload = await uploadImageAction({
      base64,
      fileName: `wp-product-${productId}.${ext}`,
      folder: 'wp-import',
      bucket: 'product-images',
    });
    return upload.success && upload.url ? upload.url : wpImageUrl;
  } catch {
    return wpImageUrl;
  }
}

export async function testWpConnectionAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { ok: false, error: error.message };
  }
  return testWpConnection();
}

function safeUnserialize(value: string | null | undefined): any {
  if (!value) return null;
  try {
    return unserialize(value);
  } catch {
    return null;
  }
}

// ─── Feirantes (vendedores Dokan) ──────────────────────────────────────────

export interface WpVendorPreview {
  wp_id: number;
  email: string;
  display_name: string;
  store_name: string;
  phone: string;
  city: string;
  state: string;
  registered_at: string;
  already_imported: boolean;
}

export async function previewWpVendorsAction(): Promise<{ success: boolean; data?: WpVendorPreview[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  try {
    const pool = await getWpPool();
    const [rows] = await pool.query(
      `SELECT u.ID as wp_id, u.user_email, u.display_name, u.user_registered,
              MAX(CASE WHEN um.meta_key = 'dokan_profile_settings' THEN um.meta_value END) AS dokan_profile,
              MAX(CASE WHEN um.meta_key = 'billing_phone' THEN um.meta_value END) AS billing_phone
       FROM wp_users u
       JOIN wp_usermeta um ON um.user_id = u.ID
       WHERE u.ID IN (
         SELECT user_id FROM wp_usermeta
         WHERE meta_key = 'wp_capabilities' AND meta_value LIKE '%"seller"%'
       )
       GROUP BY u.ID
       ORDER BY u.user_registered DESC`
    );

    const wpIds = (rows as any[]).map(r => r.wp_id);
    const { data: existingMap } = await supabaseAdmin
      .from('mktplace_feira_wp_import_map')
      .select('wp_id')
      .eq('wp_type', 'vendor')
      .in('wp_id', wpIds.length ? wpIds : [-1]);
    const importedIds = new Set((existingMap || []).map((r: any) => Number(r.wp_id)));

    const data: WpVendorPreview[] = (rows as any[]).map(r => {
      const profile = safeUnserialize(r.dokan_profile) || {};
      const address = profile.address || {};
      return {
        wp_id: r.wp_id,
        email: r.user_email,
        display_name: r.display_name,
        store_name: profile.store_name || r.display_name,
        phone: profile.phone || r.billing_phone || '',
        city: address.city || '',
        state: address.state || '',
        registered_at: r.user_registered,
        already_imported: importedIds.has(r.wp_id),
      };
    });

    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function importWpVendorsAction(wpIds: number[]): Promise<{ success: boolean; imported?: number; skipped?: number; errors?: string[]; error?: string }> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  try {
    const pool = await getWpPool();
    const [rows] = await pool.query(
      `SELECT u.ID as wp_id, u.user_email, u.display_name, u.user_registered,
              MAX(CASE WHEN um.meta_key = 'dokan_profile_settings' THEN um.meta_value END) AS dokan_profile,
              MAX(CASE WHEN um.meta_key = 'billing_phone' THEN um.meta_value END) AS billing_phone,
              MAX(CASE WHEN um.meta_key = 'first_name' THEN um.meta_value END) AS first_name,
              MAX(CASE WHEN um.meta_key = 'last_name' THEN um.meta_value END) AS last_name
       FROM wp_users u
       JOIN wp_usermeta um ON um.user_id = u.ID
       WHERE u.ID IN (?)
       GROUP BY u.ID`,
      [wpIds]
    );

    for (const r of rows as any[]) {
      try {
        // Já importado antes? não duplica.
        const { data: existing } = await supabaseAdmin
          .from('mktplace_feira_wp_import_map')
          .select('supabase_id')
          .eq('wp_type', 'vendor')
          .eq('wp_id', r.wp_id)
          .maybeSingle();
        if (existing) { skipped++; continue; }

        if (!r.user_email) { errors.push(`WP #${r.wp_id}: sem e-mail, pulado.`); continue; }

        const profile = safeUnserialize(r.dokan_profile) || {};
        const address = profile.address || {};
        const fullName = [r.first_name, r.last_name].filter(Boolean).join(' ') || r.display_name;
        const storeName = profile.store_name || r.display_name || fullName;
        const phone = profile.phone || r.billing_phone || '';

        // Encontra ou cria a conta de autenticação (partners.id referencia
        // auth.users — não dá pra copiar o ID do WordPress direto).
        let supabaseUserId: string | null = null;
        const tempPassword = `Wp!${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email: r.user_email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: fullName, user_type: 'vendor', imported_from: 'wordpress' },
        });

        if (createErr) {
          const { data: usersData } = await supabaseAdmin.auth.admin.listUsers();
          const found = usersData?.users.find(u => u.email?.toLowerCase() === r.user_email.toLowerCase());
          if (found) supabaseUserId = found.id;
        } else {
          supabaseUserId = createdAuth.user.id;
        }

        if (!supabaseUserId) {
          errors.push(`${r.user_email}: não foi possível criar/encontrar a conta (${createErr?.message}).`);
          continue;
        }

        const { error: partnerErr } = await supabaseAdmin.from('mktplace_feira_partners').upsert({
          id: supabaseUserId,
          email: r.user_email,
          full_name: fullName,
          business_name: storeName,
          phone: phone || null,
          user_type: 'vendor',
          status: 'pending',
        }, { onConflict: 'id' });
        if (partnerErr) { errors.push(`${r.user_email}: ${partnerErr.message}`); continue; }

        await supabaseAdmin.from(getTableName('producers')).upsert({
          id: supabaseUserId,
          stall_name: storeName,
        }, { onConflict: 'id' });

        const { error: mapErr } = await supabaseAdmin.from('mktplace_feira_wp_import_map').insert({
          wp_type: 'vendor',
          wp_id: r.wp_id,
          supabase_id: supabaseUserId,
        });
        if (mapErr) { errors.push(`${r.user_email}: importado mas falhou registrar mapeamento (${mapErr.message}).`); continue; }

        imported++;
      } catch (rowErr: any) {
        errors.push(`WP #${r.wp_id}: ${rowErr.message}`);
      }
    }

    return { success: true, imported, skipped, errors };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Produtos WooCommerce ───────────────────────────────────────────────────

export interface WpProductPreview {
  wp_id: number;
  title: string;
  price: number;
  sku: string;
  stock: number;
  image_url: string | null;
  author_wp_id: number;
  vendor_mapped: boolean;
  already_imported: boolean;
}

export async function previewWpProductsAction(): Promise<{ success: boolean; data?: WpProductPreview[]; truncated?: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  try {
    const pool = await getWpPool();
    const [countRows] = await pool.query(
      `SELECT COUNT(*) as total FROM wp_posts WHERE post_type = 'product' AND post_status = 'publish'`
    );
    const totalProducts = Number((countRows as any[])[0]?.total || 0);

    const [rows] = await pool.query(
      `SELECT p.ID as wp_id, p.post_title, p.post_author,
              MAX(CASE WHEN pm.meta_key = '_price' THEN pm.meta_value END) AS price,
              MAX(CASE WHEN pm.meta_key = '_sku' THEN pm.meta_value END) AS sku,
              MAX(CASE WHEN pm.meta_key = '_stock' THEN pm.meta_value END) AS stock,
              MAX(CASE WHEN pm.meta_key = '_thumbnail_id' THEN pm.meta_value END) AS thumbnail_id
       FROM wp_posts p
       LEFT JOIN wp_postmeta pm ON pm.post_id = p.ID
       WHERE p.post_type = 'product' AND p.post_status = 'publish'
       GROUP BY p.ID
       ORDER BY p.post_date DESC
       LIMIT ?`,
      [PRODUCTS_FETCH_CAP]
    );

    const productRows = rows as any[];
    const thumbIds = productRows.map(r => r.thumbnail_id).filter(Boolean);
    let thumbMap = new Map<string, string>();
    if (thumbIds.length) {
      const [thumbRows] = await pool.query(`SELECT ID, guid FROM wp_posts WHERE ID IN (?)`, [thumbIds]);
      thumbMap = new Map((thumbRows as any[]).map(t => [String(t.ID), t.guid]));
    }

    const wpIds = productRows.map(r => r.wp_id);
    const authorIds = [...new Set(productRows.map(r => r.post_author))];

    const [{ data: existingMap }, { data: vendorMap }] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_wp_import_map')
        .select('wp_id')
        .eq('wp_type', 'product')
        .in('wp_id', wpIds.length ? wpIds : [-1]),
      supabaseAdmin
        .from('mktplace_feira_wp_import_map')
        .select('wp_id')
        .eq('wp_type', 'vendor')
        .in('wp_id', authorIds.length ? authorIds : [-1]),
    ]);
    const importedProductIds = new Set((existingMap || []).map((r: any) => Number(r.wp_id)));
    const mappedVendorIds = new Set((vendorMap || []).map((r: any) => Number(r.wp_id)));

    const data: WpProductPreview[] = productRows.map(r => ({
      wp_id: r.wp_id,
      title: r.post_title,
      price: parseFloat(r.price) || 0,
      sku: r.sku || '',
      stock: parseInt(r.stock) || 0,
      image_url: r.thumbnail_id ? thumbMap.get(String(r.thumbnail_id)) || null : null,
      author_wp_id: r.post_author,
      vendor_mapped: mappedVendorIds.has(r.post_author),
      already_imported: importedProductIds.has(r.wp_id),
    }));

    return { success: true, data, truncated: totalProducts > PRODUCTS_FETCH_CAP };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function importWpProductsAction(wpIds: number[]): Promise<{ success: boolean; imported?: number; skipped?: number; errors?: string[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  try {
    const pool = await getWpPool();
    const [rows] = await pool.query(
      `SELECT p.ID as wp_id, p.post_title, p.post_content, p.post_author,
              MAX(CASE WHEN pm.meta_key = '_price' THEN pm.meta_value END) AS price,
              MAX(CASE WHEN pm.meta_key = '_sku' THEN pm.meta_value END) AS sku,
              MAX(CASE WHEN pm.meta_key = '_stock' THEN pm.meta_value END) AS stock,
              MAX(CASE WHEN pm.meta_key = '_thumbnail_id' THEN pm.meta_value END) AS thumbnail_id
       FROM wp_posts p
       LEFT JOIN wp_postmeta pm ON pm.post_id = p.ID
       WHERE p.ID IN (?)
       GROUP BY p.ID`,
      [wpIds]
    );

    const productRows = rows as any[];
    const thumbIds = productRows.map(r => r.thumbnail_id).filter(Boolean);
    let thumbMap = new Map<string, string>();
    if (thumbIds.length) {
      const [thumbRows] = await pool.query(`SELECT ID, guid FROM wp_posts WHERE ID IN (?)`, [thumbIds]);
      thumbMap = new Map((thumbRows as any[]).map(t => [String(t.ID), t.guid]));
    }

    for (const r of productRows) {
      try {
        const { data: existing } = await supabaseAdmin
          .from('mktplace_feira_wp_import_map')
          .select('supabase_id')
          .eq('wp_type', 'product')
          .eq('wp_id', r.wp_id)
          .maybeSingle();
        if (existing) { skipped++; continue; }

        const { data: vendorRow } = await supabaseAdmin
          .from('mktplace_feira_wp_import_map')
          .select('supabase_id')
          .eq('wp_type', 'vendor')
          .eq('wp_id', r.post_author)
          .maybeSingle();

        if (!vendorRow) {
          errors.push(`"${r.post_title}" (WP #${r.wp_id}): o feirante (WP #${r.post_author}) ainda não foi importado — importe os feirantes primeiro.`);
          continue;
        }

        const wpImageUrl = r.thumbnail_id ? thumbMap.get(String(r.thumbnail_id)) || null : null;
        const imageUrl = await copyImageToStorage(wpImageUrl, r.wp_id);

        const { data: inserted, error: insertErr } = await supabaseAdmin
          .from(getTableName('products'))
          .insert({
            producer_id: vendorRow.supabase_id,
            title: r.post_title,
            description: (r.post_content || '').replace(/<[^>]+>/g, '').slice(0, 2000),
            price: parseFloat(r.price) || 0,
            unit: 'unidade',
            stock: parseInt(r.stock) || 0,
            image_url: imageUrl,
            is_active: true,
          })
          .select('id')
          .single();

        if (insertErr) { errors.push(`"${r.post_title}": ${insertErr.message}`); continue; }

        await supabaseAdmin.from('mktplace_feira_wp_import_map').insert({
          wp_type: 'product',
          wp_id: r.wp_id,
          supabase_id: inserted.id,
        });

        imported++;
      } catch (rowErr: any) {
        errors.push(`WP #${r.wp_id}: ${rowErr.message}`);
      }
    }

    return { success: true, imported, skipped, errors };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Clientes finais (compradores WooCommerce) ─────────────────────────────
// Usuários WP com o papel "customer" e SEM o papel "seller" — quem já é
// vendedor Dokan é tratado como feirante, não como cliente comum.

export interface WpCustomerPreview {
  wp_id: number;
  email: string;
  full_name: string;
  phone: string;
  registered_at: string;
  already_imported: boolean;
}

export async function previewWpCustomersAction(): Promise<{ success: boolean; data?: WpCustomerPreview[]; truncated?: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  try {
    const pool = await getWpPool();
    const [rows] = await pool.query(
      `SELECT u.ID as wp_id, u.user_email, u.display_name, u.user_registered,
              MAX(CASE WHEN um.meta_key = 'first_name' THEN um.meta_value END) AS first_name,
              MAX(CASE WHEN um.meta_key = 'last_name' THEN um.meta_value END) AS last_name,
              MAX(CASE WHEN um.meta_key = 'billing_phone' THEN um.meta_value END) AS billing_phone
       FROM wp_users u
       JOIN wp_usermeta um ON um.user_id = u.ID
       WHERE u.ID IN (
         SELECT user_id FROM wp_usermeta
         WHERE meta_key = 'wp_capabilities' AND meta_value LIKE '%"customer"%'
       )
       AND u.ID NOT IN (
         SELECT user_id FROM wp_usermeta
         WHERE meta_key = 'wp_capabilities' AND meta_value LIKE '%"seller"%'
       )
       GROUP BY u.ID
       ORDER BY u.user_registered DESC
       LIMIT ?`,
      [PRODUCTS_FETCH_CAP]
    );

    const custRows = rows as any[];
    const wpIds = custRows.map(r => r.wp_id);
    const { data: existingMap } = await supabaseAdmin
      .from('mktplace_feira_wp_import_map')
      .select('wp_id')
      .eq('wp_type', 'customer')
      .in('wp_id', wpIds.length ? wpIds : [-1]);
    const importedIds = new Set((existingMap || []).map((r: any) => Number(r.wp_id)));

    const data: WpCustomerPreview[] = custRows.map(r => ({
      wp_id: r.wp_id,
      email: r.user_email,
      full_name: [r.first_name, r.last_name].filter(Boolean).join(' ') || r.display_name,
      phone: r.billing_phone || '',
      registered_at: r.user_registered,
      already_imported: importedIds.has(r.wp_id),
    }));

    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function importWpCustomersAction(wpIds: number[]): Promise<{ success: boolean; imported?: number; skipped?: number; errors?: string[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  try {
    const pool = await getWpPool();
    const [rows] = await pool.query(
      `SELECT u.ID as wp_id, u.user_email, u.display_name,
              MAX(CASE WHEN um.meta_key = 'first_name' THEN um.meta_value END) AS first_name,
              MAX(CASE WHEN um.meta_key = 'last_name' THEN um.meta_value END) AS last_name,
              MAX(CASE WHEN um.meta_key = 'billing_phone' THEN um.meta_value END) AS billing_phone
       FROM wp_users u
       JOIN wp_usermeta um ON um.user_id = u.ID
       WHERE u.ID IN (?)
       GROUP BY u.ID`,
      [wpIds]
    );

    for (const r of rows as any[]) {
      try {
        const { data: existing } = await supabaseAdmin
          .from('mktplace_feira_wp_import_map')
          .select('supabase_id')
          .eq('wp_type', 'customer')
          .eq('wp_id', r.wp_id)
          .maybeSingle();
        if (existing) { skipped++; continue; }

        if (!r.user_email) { errors.push(`WP #${r.wp_id}: sem e-mail, pulado.`); continue; }

        const fullName = [r.first_name, r.last_name].filter(Boolean).join(' ') || r.display_name;
        const tempPassword = `Wp!${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

        let supabaseUserId: string | null = null;
        const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email: r.user_email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: fullName, user_type: 'customer', imported_from: 'wordpress' },
        });

        if (createErr) {
          const { data: usersData } = await supabaseAdmin.auth.admin.listUsers();
          const found = usersData?.users.find(u => u.email?.toLowerCase() === r.user_email.toLowerCase());
          if (found) supabaseUserId = found.id;
        } else {
          supabaseUserId = createdAuth.user.id;
        }

        if (!supabaseUserId) {
          errors.push(`${r.user_email}: não foi possível criar/encontrar a conta (${createErr?.message}).`);
          continue;
        }

        const { error: custErr } = await supabaseAdmin.from(getTableName('userb2c')).upsert({
          id: supabaseUserId,
          email: r.user_email,
          full_name: fullName,
          phone: r.billing_phone || null,
        }, { onConflict: 'id' });
        if (custErr) { errors.push(`${r.user_email}: ${custErr.message}`); continue; }

        const { error: mapErr } = await supabaseAdmin.from('mktplace_feira_wp_import_map').insert({
          wp_type: 'customer',
          wp_id: r.wp_id,
          supabase_id: supabaseUserId,
        });
        if (mapErr) { errors.push(`${r.user_email}: importado mas falhou registrar mapeamento (${mapErr.message}).`); continue; }

        imported++;
      } catch (rowErr: any) {
        errors.push(`WP #${r.wp_id}: ${rowErr.message}`);
      }
    }

    return { success: true, imported, skipped, errors };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
