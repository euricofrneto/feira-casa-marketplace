-- Função para resetar senha diretamente em auth.users quando o GoTrue admin API falha
-- ("Database error loading user"). Exige service_role para ser chamada.
create or replace function public.reset_user_password_direct(
  p_user_id  uuid,
  p_password text
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  update auth.users
  set
    encrypted_password = crypt(p_password, gen_salt('bf')),
    updated_at         = now()
  where id = p_user_id;

  if not found then
    raise exception 'Usuário % não encontrado em auth.users', p_user_id;
  end if;
end;
$$;

-- Revogar acesso público; apenas service_role pode chamar
revoke execute on function public.reset_user_password_direct(uuid, text) from public, anon, authenticated;
grant execute on function public.reset_user_password_direct(uuid, text) to service_role;
