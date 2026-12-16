'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin, requireUser } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';

/**
 * Busca todos os membros da equipe interna a partir da tabela de admins.
 */
export async function fetchTeamMembersAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('admins'))
      .select(`
        id,
        email,
        full_name,
        department,
        job_role,
        role_id,
        created_at,
        mktplace_feira_roles!role_id(
          id,
          name,
          color
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }
    
    return { success: true, data: data.map(d => ({ ...d, user_type: 'admin' })) };
  } catch (error: any) {
    console.error('[Actions] Erro ao buscar equipe:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Convida um novo membro da equipe criando o usuário direto com uma senha
 * temporária (gerada no cliente) em vez de um link mágico por e-mail — não
 * depende do SMTP do Supabase Auth estar configurado.
 */
export async function inviteTeamMemberAction(email: string, fullName: string, roleId: string, tempPassword: string) {
  try {
    await requireAdmin();
    let userId = '';

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        user_type: 'admin',
      },
    });

    if (authError) {
      if (authError.message.includes('already been registered') || authError.message.includes('already exists')) {
        // O usuário já existe (ex: cliente). Vamos buscar o ID dele na auth.users (via admin API)
        let userIdFound = null;

        // Estratégia 1: Procurar na auth.users (paginação limitada)
        const { data: usersData } = await supabaseAdmin.auth.admin.listUsers();
        const existingUser = usersData?.users.find(u => u.email?.toLowerCase() === email.toLowerCase());
        if (existingUser) {
          userIdFound = existingUser.id;
        }

        // Estratégia 2: Procurar nas nossas tabelas (se não achou no listUsers)
        if (!userIdFound) {
          const tablesToCheck = ['mktplace_feira_customers', 'mktplace_feira_profiles', 'mktplace_feira_partners'];
          for (const table of tablesToCheck) {
            const { data: found } = await supabaseAdmin.from(table).select('id').eq('email', email).maybeSingle();
            if (found?.id) {
              userIdFound = found.id;
              break;
            }
          }
        }
          
        if (userIdFound) {
          userId = userIdFound;
          // Promove o usuário existente: forçamos a senha temporária e os metadados
          const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
            password: tempPassword,
            user_metadata: { full_name: fullName, user_type: 'admin' }
          });
          if (updateError) throw new Error('Erro ao promover conta existente: ' + updateError.message);
        } else {
          throw new Error('Este e-mail já está registrado mas não foi encontrado. Contate o suporte.');
        }
      } else {
        throw new Error(authError.message);
      }
    } else {
      userId = authData.user.id;
    }

    const { error: adminError } = await supabaseAdmin
      .from(getTableName('admins'))
      .upsert({
        id: userId,
        email: email,
        full_name: fullName,
        department: 'Administrativo',
        job_role: 'Membro da Equipe',
        permissions: '[]',
        access_level: 'master',
        role_id: roleId
      }, { onConflict: 'id' });
      
    if (adminError) {
       console.warn('Erro ao inserir em admins:', adminError.message);
       throw new Error('Erro ao salvar o admin: ' + adminError.message);
    }

    return { success: true, user: { id: userId, email } };
  } catch (error: any) {
    console.error('[Actions] Erro ao convidar membro:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Atualiza o cargo (role_id) de um membro da equipe existente.
 */
export async function updateTeamMemberRoleAction(userId: string, roleId: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('admins'))
      .update({
        role_id: roleId
      })
      .eq('id', userId);

    if (error) throw new Error(error.message);

    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao atualizar cargo:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Exclui um membro da equipe.
 */
export async function deleteTeamMemberAction(userId: string) {
  try {
    const admin = await requireAdmin();
    // Exclui o usuário da autenticação
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authError) throw new Error(authError.message);

    await supabaseAdmin
      .from(getTableName('admins'))
      .delete()
      .eq('id', userId);

    await logAuditAction({
      user_id: admin.id,
      action: 'DELETE_TEAM_MEMBER',
      module: 'USUARIOS',
      details: { deleted_user_id: userId },
    });

    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao excluir membro:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Gera uma nova senha temporária para um membro existente (ex: perdeu a
 * senha antes de trocá-la) e marca must_change_password novamente.
 */
export async function resetTempPasswordAction(userId: string, tempPassword: string) {
  try {
    const admin = await requireAdmin();
    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, { password: tempPassword });
    if (authError) throw new Error(authError.message);

    const { error: adminError } = await supabaseAdmin
      .from(getTableName('admins'))
      .update({ must_change_password: true })
      .eq('id', userId);
    if (adminError) console.warn('Erro ao marcar must_change_password:', adminError.message);

    await logAuditAction({
      user_id: admin.id,
      action: 'RESET_TEMP_PASSWORD',
      module: 'USUARIOS',
      details: { target_user_id: userId },
    });

    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao gerar nova senha temporária:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Marca que o usuário logado concluiu a troca da senha temporária. Usa o
 * usuário da própria sessão (não um id vindo do cliente) para que ninguém
 * possa limpar a flag de outra pessoa.
 */
export async function clearMustChangePasswordAction() {
  try {
    const user = await requireUser();
    const { error } = await supabaseAdmin
      .from(getTableName('admins'))
      .update({ must_change_password: false })
      .eq('id', user.id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    console.error('[Actions] Erro ao limpar must_change_password:', error.message);
    return { success: false, error: error.message };
  }
}
