import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const userId = admin.id;
    const userEmail = admin.email ?? '';

    const { data: profile } = await supabaseAdmin
      .from('mktplace_feira_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    const { data: adminRecord } = await supabaseAdmin
      .from('mktplace_feira_admins')
      .select('*')
      .eq('email', userEmail)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      data: {
        admin_nome: profile?.full_name || adminRecord?.full_name || '',
        admin_email: profile?.email || adminRecord?.email || userEmail,
        admin_whatsapp: profile?.phone || adminRecord?.phone || '',
        admin_departamento: adminRecord?.department || '',
        admin_cargo: adminRecord?.job_role || '',
        admin_bio: adminRecord?.bio || '',
        admin_cep: profile?.cep || adminRecord?.cep || '',
        admin_logradouro: profile?.logradouro || adminRecord?.logradouro || '',
        admin_numero: profile?.numero || adminRecord?.numero || '',
        admin_complemento: profile?.complemento || adminRecord?.complemento || '',
        admin_bairro: profile?.bairro || adminRecord?.bairro || '',
        admin_cidade: profile?.cidade || adminRecord?.cidade || '',
        admin_estado: profile?.estado || adminRecord?.estado || '',
        admin_cpf: profile?.cpf || adminRecord?.cpf || '',
        admin_data_nascimento: profile?.birth_date || adminRecord?.birth_date || '',
        admin_genero: profile?.gender || adminRecord?.gender || '',
        admin_avatar_url: profile?.avatar_url || '',
      }
    });
  } catch (error: any) {
    const status = /Não autorizado|Acesso negado|Sessão inválida/.test(error.message) ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const userId = admin.id;
    const userEmail = admin.email ?? '';

    const body = await req.json();

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Payload inválido' }, { status: 400 });
    }

    // Grava direto com supabaseAdmin (service-role) em vez de syncUserProfile/
    // syncAdminRecord — essas duas passam por database.ts's upsertData(), que
    // usa o cliente ANON (correto pra fluxos de cadastro client-side, onde
    // RLS + auth.uid() da própria sessão liberam o insert/update). Aqui é uma
    // Route Handler server-side: não existe sessão de navegador nenhuma pra
    // esse cliente anon carregar, então a policy "auth.uid() = id" da tabela
    // profiles rejeitava o UPDATE silenciosamente — upsertData() até
    // retornava {success:false}, mas ninguém checava, então a rota sempre
    // respondia sucesso mesmo sem gravar nada (foto, dados pessoais, etc.).

    const { error: profileError } = await supabaseAdmin
      .from('mktplace_feira_profiles')
      .upsert({
        id: userId,
        email: body.admin_email || userEmail,
        full_name: body.admin_nome,
        phone: body.admin_whatsapp,
        user_type: 'admin',
        cep: body.admin_cep,
        logradouro: body.admin_logradouro,
        numero: body.admin_numero,
        complemento: body.admin_complemento,
        bairro: body.admin_bairro,
        cidade: body.admin_cidade,
        estado: body.admin_estado,
        cpf: body.admin_cpf,
        // Coluna date do Postgres rejeita string vazia ("" não é uma data
        // válida) — o campo <input type="date"> manda "" quando está em
        // branco, então precisa virar null explicitamente.
        birth_date: body.admin_data_nascimento || null,
        gender: body.admin_genero,
        avatar_url: body.admin_avatar_url,
      }, { onConflict: 'id' });

    if (profileError) {
      return NextResponse.json({ success: false, error: profileError.message }, { status: 500 });
    }

    // Preserva o access_level já cadastrado (não força "master" a cada save
    // — isso promoveria silenciosamente qualquer admin limitado ao salvar o
    // próprio perfil).
    const { data: existingAdmin } = await supabaseAdmin
      .from('mktplace_feira_admins')
      .select('access_level, permissions')
      .eq('email', userEmail)
      .maybeSingle();

    // mktplace_feira_admins só tem email/full_name/department/job_role/
    // access_level (+ metadados internos) — os campos de endereço/pessoais
    // (cep, telefone, bio, data de nascimento etc.) vivem só em
    // mktplace_feira_profiles, gravados acima. Mandar essas colunas aqui
    // quebra o upsert inteiro (coluna inexistente / NOT NULL sem default).
    const { error: adminError } = await supabaseAdmin
      .from('mktplace_feira_admins')
      .upsert({
        email: body.admin_email || userEmail,
        full_name: body.admin_nome,
        department: body.admin_departamento || '',
        job_role: body.admin_cargo || '',
        access_level: existingAdmin?.access_level || 'master',
        permissions: existingAdmin?.permissions || 'all',
      }, { onConflict: 'email' });

    if (adminError) {
      return NextResponse.json({ success: false, error: adminError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    const status = /Não autorizado|Acesso negado|Sessão inválida/.test(error.message) ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
