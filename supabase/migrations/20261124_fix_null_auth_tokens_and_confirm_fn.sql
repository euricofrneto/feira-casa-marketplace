-- Corrige registros legados em auth.users com colunas de token NULL (que causam
-- "sql: Scan error ... converting NULL to string is unsupported" no GoTrue),
-- normaliza auth.identities.provider_id = user_id::text para provider = 'email'
-- e atualiza admin_confirm_user_email para higienizar essas colunas automaticamente.

UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, ''),
  encrypted_password = COALESCE(encrypted_password, ''),
  updated_at = now()
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL
   OR email_change_token_current IS NULL
   OR phone_change IS NULL
   OR phone_change_token IS NULL
   OR reauthentication_token IS NULL
   OR encrypted_password IS NULL;

UPDATE auth.identities
SET
  provider_id = user_id::text,
  updated_at = now()
WHERE provider = 'email'
  AND provider_id <> user_id::text;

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
  -- Confirma o e-mail e higieniza colunas de texto exigidas como não-nulas pelo GoTrue
  UPDATE auth.users
  SET
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    confirmation_token = COALESCE(confirmation_token, ''),
    recovery_token = COALESCE(recovery_token, ''),
    email_change_token_new = COALESCE(email_change_token_new, ''),
    email_change = COALESCE(email_change, ''),
    email_change_token_current = COALESCE(email_change_token_current, ''),
    phone_change = COALESCE(phone_change, ''),
    phone_change_token = COALESCE(phone_change_token, ''),
    reauthentication_token = COALESCE(reauthentication_token, ''),
    encrypted_password = COALESCE(encrypted_password, ''),
    updated_at = now()
  WHERE id = p_user_id
  RETURNING email, email_confirmed_at INTO v_email, v_confirmed_at;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não encontrado em auth.users');
  END IF;

  -- Garante que existe ao menos uma identity 'email' com provider_id = user_id::text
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
      p_user_id::text,
      jsonb_build_object('sub', p_user_id::text, 'email', v_email, 'email_verified', true),
      'email',
      now(), now(), now()
    )
    ON CONFLICT DO NOTHING;
  ELSE
    UPDATE auth.identities
    SET provider_id = p_user_id::text,
        identity_data = identity_data || jsonb_build_object('email_verified', true),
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

REVOKE ALL ON FUNCTION public.admin_confirm_user_email(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_user_email(uuid) TO service_role;
