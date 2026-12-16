'use server';

import { sendEmail, emailTemplates, isEmailTemplateEnabled } from './email';
import { supabaseAdmin } from './supabaseAdmin';
import { getTableName } from './supabase';
import { sendWhatsApp, sendWhatsAppHuman } from './whatsapp';

// ── Modelos de notificação in-app (in Admin > Comunicação > E-mail & SMTP >
// Templates > Templates de Notificação) ─────────────────────────────────────
// Mesmo padrão de isEmailTemplateEnabled em email.ts: lê direto do banco sem
// requireAdmin, porque isto roda durante o checkout (sessão de cliente) ou
// num webhook (sem sessão nenhuma) — nunca numa página de admin.

const NOTIFICATION_TEMPLATES_KEY = 'notification_templates';

type NotificationTemplateDef = { enabled: boolean; title: string; message: string };

const DEFAULT_NOTIFICATION_TEMPLATES: Record<string, NotificationTemplateDef> = {
  novo_pedido: {
    enabled: true,
    title: 'Novo Pedido Recebido',
    message: 'Você recebeu um novo pedido (#{{numero}}) de {{cliente}}.',
  },
  pedido_confirmado: {
    enabled: true,
    title: 'Pedido Confirmado',
    message: 'O pagamento do pedido #{{numero}} foi confirmado. Prepare-o para entrega.',
  },
  pedido_processando: {
    enabled: true,
    title: '📦 Prepare o Pedido #{{numero}}',
    message: 'O pedido #{{numero}} de {{cliente}} está em processamento. Separe os itens e prepare para entrega.',
  },
  pedido_selado: {
    enabled: true,
    title: 'Pedido selado com lacres de segurança',
    message: 'Seu pedido #{{numero}} foi selado com os lacres [{{lacres}}]. Confira se estão intactos ao receber.',
  },
};

async function getNotificationTemplate(key: string): Promise<NotificationTemplateDef> {
  const fallback = DEFAULT_NOTIFICATION_TEMPLATES[key];
  try {
    const { data } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', NOTIFICATION_TEMPLATES_KEY)
      .maybeSingle();
    const saved = data?.value?.[key];
    if (!saved) return fallback;
    return {
      enabled: saved.enabled ?? fallback.enabled,
      title: saved.title || fallback.title,
      message: saved.message || fallback.message,
    };
  } catch {
    return fallback;
  }
}

function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

// ── Ledger p/ Relatório do Contador (Admin > Relatórios Financeiros >
// Relatório para Contador) ──────────────────────────────────────────────────
// mktplace_feira_transactions nunca recebia nenhum insert em lugar nenhum do
// código — a tela sempre mostrava R$0,00 mesmo com vendas reais, porque não
// existia "porta de entrada" nenhuma pra essa tabela. Este é o ponto único
// que grava um lançamento sempre que um pagamento é confirmado de verdade
// (webhook do Mercado Pago ou aprovação síncrona de cartão).
export async function recordAccountingTransaction(params: {
  orderNumber: string;
  customerName: string;
  amount: number;
}): Promise<void> {
  try {
    await supabaseAdmin.from(getTableName('transactions')).insert({
      descricao: `Pedido #${params.orderNumber} — ${params.customerName}`,
      valor: params.amount,
      tipo: 'receita',
      status: 'pago',
      data_transacao: new Date().toISOString(),
    });
  } catch {
    // Nunca quebrar o fluxo de pagamento por causa do relatório contábil
  }
}

// ── Full notification on order creation ────────────────────────────────────────

export async function notifyOrderCreated(orderId: string): Promise<void> {
  try {
    // Fetch order with items
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select(`
        id, order_number, total_amount, payment_method,
        delivery_method, delivery_address,
        scheduled_date, scheduled_time, customer_id,
        mktplace_feira_order_items (
          product_title, quantity, unit_price, producer_id
        )
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return;

    // Fetch customer info
    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('full_name, email, phone')
      .eq('id', order.customer_id)
      .maybeSingle();

    const customerName  = customer?.full_name ?? 'Cliente';
    const customerEmail = customer?.email ?? '';
    const customerPhone = customer?.phone ?? '';

    const items = (order.mktplace_feira_order_items ?? []).map((i: any) => ({
      name: i.product_title,
      qty: i.quantity,
      price: i.unit_price,
    }));

    // Fetch vendor contacts for each unique producer
    const producerIds = [...new Set(
      (order.mktplace_feira_order_items ?? [])
        .map((i: any) => i.producer_id)
        .filter(Boolean)
    )];

    let vendors: { name: string; phone: string }[] = [];
    if (producerIds.length > 0) {
      const { data: producers } = await supabaseAdmin
        .from('mktplace_feira_producers')
        .select('stall_name, whatsapp')
        .in('id', producerIds);
      vendors = (producers ?? []).map((p: any) => ({
        name: p.stall_name ?? '',
        phone: p.whatsapp ?? '',
      }));
    }

    // ── Send confirmation email to buyer ──────────────────────────────────────
    if (customerEmail && await isEmailTemplateEnabled('confirmacao_pedido')) {
      const itemsHtml = items
        .map(i => `<p style="margin:4px 0"><strong>${i.name}</strong> × ${i.qty} — R$ ${(i.price * i.qty).toFixed(2)}</p>`)
        .join('');
      const tmpl = await emailTemplates.confirmacao_pedido(
        order.order_number,
        `R$ ${Number(order.total_amount).toFixed(2).replace('.', ',')}`,
        itemsHtml
      );
      await sendEmail({
        to: customerEmail,
        subject: tmpl.subject,
        html: tmpl.html,
        templateKey: 'confirmacao_pedido',
      });
    }

    // ── Notificar feirantes via WhatsApp — simulação humana (um a um) ────────
    {
      const total = Number(order.total_amount).toFixed(2).replace('.', ',');
      const date  = order.scheduled_date ? ` | 📅 ${order.scheduled_date} ${order.scheduled_time ?? ''}` : '';
      const msg   = `🛒 Novo pedido #${order.order_number} de ${customerName}\n💰 R$ ${total}${date}\nAcesse o portal para confirmar.`;
      for (const v of vendors) await sendWhatsAppHuman(v.phone, msg);
    }

    // ── Insert UI Notification for each vendor ──────────────────────────────
    if (producerIds.length > 0) {
      const tmpl = await getNotificationTemplate('novo_pedido');
      if (tmpl.enabled) {
        const vars = { numero: order.order_number, cliente: customerName };
        const notifications = producerIds.map(pid => ({
          user_id: pid,
          title: fillTemplate(tmpl.title, vars),
          message: fillTemplate(tmpl.message, vars),
          type: 'info',
          link: `/portal/feirante/pedidos/${order.id}`,
          read: false,
          template_key: 'novo_pedido',
        }));
        await supabaseAdmin.from(getTableName('notifications')).insert(notifications);
      }
    }

  } catch {
    // Notifications must never break the order flow
  }
}

// ── Notification on payment confirmed ─────────────────────────────────────────

export async function notifyOrderConfirmed(orderId: string): Promise<void> {
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select(`
        id, order_number, total_amount, payment_method,
        delivery_method, scheduled_date, scheduled_time, customer_id,
        mktplace_feira_order_items (
          product_title, quantity, unit_price, producer_id
        )
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return;

    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('full_name, email, phone')
      .eq('id', order.customer_id)
      .maybeSingle();

    await recordAccountingTransaction({
      orderNumber: order.order_number,
      customerName: customer?.full_name ?? 'Cliente',
      amount: Number(order.total_amount),
    });

    const items = (order.mktplace_feira_order_items ?? []).map((i: any) => ({
      name: i.product_title,
      qty: i.quantity,
      price: i.unit_price,
    }));

    const producerIds = [...new Set(
      (order.mktplace_feira_order_items ?? [])
        .map((i: any) => i.producer_id)
        .filter(Boolean)
    )];

    let vendors: { name: string; phone: string }[] = [];
    if (producerIds.length > 0) {
      const { data: producers } = await supabaseAdmin
        .from('mktplace_feira_producers')
        .select('stall_name, whatsapp')
        .in('id', producerIds);
      vendors = (producers ?? []).map((p: any) => ({
        name: p.stall_name ?? '',
        phone: p.whatsapp ?? '',
      }));
    }

    // ── Notificar feirantes via WhatsApp — simulação humana (um a um) ────────
    {
      const total = Number(order.total_amount).toFixed(2).replace('.', ',');
      const msg   = `✅ Pagamento confirmado! Pedido #${order.order_number} — R$ ${total}\nPrepare o pedido para entrega.`;
      for (const v of vendors) await sendWhatsAppHuman(v.phone, msg);
    }

    // ── Insert UI Notification for each vendor ──────────────────────────────
    if (producerIds.length > 0) {
      const tmpl = await getNotificationTemplate('pedido_confirmado');
      if (tmpl.enabled) {
        const vars = { numero: order.order_number };
        const notifications = producerIds.map(pid => ({
          user_id: pid,
          title: fillTemplate(tmpl.title, vars),
          message: fillTemplate(tmpl.message, vars),
          type: 'success',
          link: `/portal/feirante/pedidos/${order.id}`,
          read: false,
          template_key: 'pedido_confirmado',
        }));
        await supabaseAdmin.from(getTableName('notifications')).insert(notifications);
      }
    }

  } catch {
    // Never break the webhook flow
  }
}

// ── Notification when order auto-advances to 'processando' ───────────────────
// Called automatically 1 minute after payment is confirmed. Notifies each
// vendor via n8n (WhatsApp) and inserts an in-app notification in the portal.

export async function notifyOrderProcessing(orderId: string): Promise<void> {
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select(`
        id, order_number, total_amount, payment_method,
        delivery_method, delivery_address,
        scheduled_date, scheduled_time, customer_id,
        mktplace_feira_order_items (
          product_title, quantity, unit_price, producer_id
        )
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return;

    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('full_name, email, phone')
      .eq('id', order.customer_id)
      .maybeSingle();

    const customerName = customer?.full_name ?? 'Cliente';

    const items = (order.mktplace_feira_order_items ?? []).map((i: any) => ({
      name: i.product_title,
      qty: i.quantity,
      price: i.unit_price,
    }));

    const producerIds = [...new Set(
      (order.mktplace_feira_order_items ?? [])
        .map((i: any) => i.producer_id)
        .filter(Boolean)
    )];

    let vendors: { name: string; phone: string }[] = [];
    if (producerIds.length > 0) {
      const { data: producers } = await supabaseAdmin
        .from('mktplace_feira_producers')
        .select('stall_name, whatsapp')
        .in('id', producerIds);
      vendors = (producers ?? []).map((p: any) => ({
        name: p.stall_name ?? '',
        phone: p.whatsapp ?? '',
      }));
    }

    // ── Notificar feirantes via WhatsApp — simulação humana (um a um) ────────
    {
      const total = Number(order.total_amount).toFixed(2).replace('.', ',');
      const msg   = `📦 Separe o pedido! #${order.order_number} de ${customerName} — R$ ${total}\nO pedido entrou em processamento.`;
      for (const v of vendors) await sendWhatsAppHuman(v.phone, msg);
    }

    // In-app notification for each vendor in the portal
    if (producerIds.length > 0) {
      const tmpl = await getNotificationTemplate('pedido_processando');
      if (tmpl.enabled) {
        const vars = { numero: order.order_number, cliente: customerName };
        const notifications = producerIds.map((pid: any) => ({
          user_id: pid,
          title: fillTemplate(tmpl.title, vars),
          message: fillTemplate(tmpl.message, vars),
          type: 'success',
          link: `/portal/feirante/pedidos/${order.id}`,
          read: false,
          template_key: 'pedido_processando',
        }));
        await supabaseAdmin.from(getTableName('notifications')).insert(notifications);
      }
    }
  } catch {
    // Never break the order flow
  }
}

// ── Notification when security seals are registered (RF-04) ────────────────
// "Seu pedido #4829 foi selado com os lacres [#94102-GO, #94103-GO]..."

export async function notifyOrderSealed(orderId: string, sealCodes: string[]): Promise<void> {
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, total_amount, payment_method, delivery_method, customer_id')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return;

    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('full_name, email, phone')
      .eq('id', order.customer_id)
      .maybeSingle();

    // ── Notificar cliente sobre os lacres via WhatsApp — simulação humana ────
    if (customer?.phone) {
      const msg = `🔒 Seu pedido #${order.order_number} foi selado com os lacres: ${sealCodes.join(', ')}. Confira se estão intactos ao receber.`;
      await sendWhatsAppHuman(customer.phone, msg);
    }

    const tmpl = await getNotificationTemplate('pedido_selado');
    if (tmpl.enabled) {
      const vars = { numero: order.order_number, lacres: sealCodes.join(', ') };
      await supabaseAdmin.from(getTableName('notifications')).insert({
        user_id: order.customer_id,
        title: fillTemplate(tmpl.title, vars),
        message: fillTemplate(tmpl.message, vars),
        type: 'info',
        link: `/portal/pedidos/${order.id}`,
        read: false,
        template_key: 'pedido_selado',
      });
    }
  } catch {
    // Never break the seal registration flow
  }
}
