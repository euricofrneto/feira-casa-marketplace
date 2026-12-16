'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireUser, isAdminUser } from '@/lib/auth';

export async function getUserDataAction(userId: string) {
  try {
    if (!userId) throw new Error("ID de usuário inválido.");

    const sessionUser = await requireUser();
    if (sessionUser.id !== userId && !(await isAdminUser(sessionUser))) {
      throw new Error('Você não tem permissão para acessar estes dados.');
    }

    const { data, error } = await supabaseAdmin
      .from(getTableName('userb2c'))
      .select('id, email, full_name, phone, cpf')
      .eq('id', userId)
      .single();

    if (error) throw new Error(error.message);
    
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateUserDataAction(userId: string, payload: any) {
  try {
    if (!userId) throw new Error("ID de usuário inválido.");

    const sessionUser = await requireUser();
    if (sessionUser.id !== userId && !(await isAdminUser(sessionUser))) {
      throw new Error('Você não tem permissão para alterar estes dados.');
    }

    const { error } = await supabaseAdmin
      .from(getTableName('userb2c'))
      .update({ 
        full_name: payload.full_name, 
        phone: payload.phone, 
        cpf: payload.cpf 
      })
      .eq('id', userId);

    if (error) throw new Error(error.message);
    
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
