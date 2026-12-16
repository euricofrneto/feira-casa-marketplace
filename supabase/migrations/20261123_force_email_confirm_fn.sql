-- Função para forçar email_confirmed_at e reparar identities quando necessário
-- Usada como safety net após admin reset de senha
CREATE OR REPLACE FUNCTION public.admin_confirm_user_email(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public
AS $$
DECLARE
  v_email text;
  v_confirmed_at timestamptz;
  v_identity_count int;
BEGIN
  -- Confirma o e-mail se ainda não estiver confirmado
  UPDATE auth.users
  SET
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    updated_at = now()
  WHERE id = p_user_id
  RETURNING email, email_confirmed_at INTO v_email, v_confirmed_at;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não encontrado em auth.users');
  END IF;

  -- Garante que existe ao menos uma identity 'email' (essencial para login via senha)
  SELECT COUNT(*) INTO v_identity_count
  FROM auth.identities
  WHERE user_id = p_user_id AND provider = 'email';

  IF v_identity_count = 0 THEN
    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      p_user_id,
      v_email,
      jsonb_build_object('sub', p_user_id::text, 'email', v_email, 'email_verified', true),
      'email',
      now(), now(), now()
    )
    ON CONFLICT DO NOTHING;
  ELSE
    -- Atualiza email_verified na identity existente
    UPDATE auth.identities
    SET identity_data = identity_data || jsonb_build_object('email_verified', true),
        updated_at = now()
    WHERE user_id = p_user_id AND provider = 'email';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'email', v_email,
    'email_confirmed_at', v_confirmed_at,
    'identity_repaired', v_identity_count = 0
  );
END;
$$;

-- Apenas service_role pode chamar
REVOKE EXECUTE ON FUNCTION public.admin_confirm_user_email(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_user_email(uuid) TO service_role;
