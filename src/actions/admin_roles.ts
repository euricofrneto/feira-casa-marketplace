'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

export async function fetchRolesAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('roles'))
      .select('*')
      .order('name', { ascending: true });

    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    console.error('[Actions] Erro ao buscar roles:', error.message);
    return { success: false, error: error.message };
  }
}

export async function syncRoleAction(roleData: any) {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('roles'))
      .upsert(roleData, { onConflict: 'name' })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    console.error('[Actions] Erro ao salvar role:', error.message);
    return { success: false, error: error.message };
  }
}

export async function deleteRoleAction(roleId: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('roles'))
      .delete()
      .eq('id', roleId);
    
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao excluir role:', error.message);
    return { success: false, error: error.message };
  }
}

export async function seedAdminRoleAction() {
  try {
    await requireAdmin();
    const { data: existing } = await supabaseAdmin
      .from(getTableName('roles'))
      .select('id, name, permissions');

    if (!existing || existing.length === 0) return { success: true, seeded: false };

    const toFix = existing.filter((r: any) =>
      /^admin/i.test((r.name || '').trim()) && !r.permissions?.all
    );
    if (toFix.length === 0) return { success: true, seeded: false };

    for (const role of toFix) {
      await supabaseAdmin
        .from(getTableName('roles'))
        .update({ permissions: { ...(role.permissions || {}), all: true } })
        .eq('id', role.id);
    }
    return { success: true, seeded: true, count: toFix.length };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function logAuditAction(logData: any) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('audit_logs'))
      .insert(logData);

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao registrar log de auditoria:', error.message);
    return { success: false, error: error.message };
  }
}

export async function fetchVendorsForRoleAction(roleId: string) {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('partners'))
      .select('id, name, type, email, status')
      .eq('role_id', roleId);
    
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function unlinkVendorRoleAction(vendorId: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('partners'))
      .update({ role_id: null })
      .eq('id', vendorId);
    
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
