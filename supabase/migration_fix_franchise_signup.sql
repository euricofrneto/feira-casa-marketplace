-- Corrige o cadastro de candidatos a franqueado (/signup/franchise) e de
-- entregadores (/signup/delivery).
--
-- Problema: o trigger public.handle_new_user() só roteava novos usuários
-- para mktplace_feira_partners quando user_type IN ('vendor','feirante','chef','lojista').
-- Candidatos a franqueado (user_type='franchise' no metadata antigo) e
-- entregadores (user_type='delivery') caiam no ramo ELSE e eram gravados em
-- mktplace_feira_profiles — uma tabela que admin/franqueados e admin/crm/delivery
-- nunca leem, então nenhum candidato aparecia lá. Esta migração:
--   1. Adiciona 'franqueado' e 'delivery' ao roteamento para mktplace_feira_partners.
--   2. Corrige quaisquer candidatos já cadastrados com o valor antigo.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- ── Feirantes, chefs, lojistas, franqueados e entregadores ────────────────
  IF v_user_type IN ('vendor', 'feirante', 'chef', 'lojista', 'franqueado', 'franchise', 'delivery') THEN
    INSERT INTO public.mktplace_feira_partners (
      id, email, full_name, phone, user_type, business_name, specialty
    )
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone',
      CASE WHEN v_user_type = 'franchise' THEN 'franqueado' ELSE v_user_type END,
      COALESCE(
        new.raw_user_meta_data->>'banca_name',
        new.raw_user_meta_data->>'business_name',
        ''
      ),
      COALESCE(new.raw_user_meta_data->>'specialty', new.raw_user_meta_data->>'target_region', new.raw_user_meta_data->>'vehicle_type')
    )
    ON CONFLICT (id) DO UPDATE SET
      email         = EXCLUDED.email,
      full_name     = COALESCE(EXCLUDED.full_name,     mktplace_feira_partners.full_name),
      phone         = COALESCE(EXCLUDED.phone,         mktplace_feira_partners.phone),
      user_type     = EXCLUDED.user_type,
      business_name = COALESCE(EXCLUDED.business_name, mktplace_feira_partners.business_name),
      specialty     = COALESCE(EXCLUDED.specialty,     mktplace_feira_partners.specialty),
      updated_at    = NOW();

  -- ── Clientes B2C ──────────────────────────────────────────────────────────
  ELSIF v_user_type IN ('b2c', 'customer') THEN
    INSERT INTO public.mktplace_feira_userb2c (id, email, full_name, phone)
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone'
    )
    ON CONFLICT (id) DO UPDATE SET
      email     = EXCLUDED.email,
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_userb2c.full_name),
      phone     = COALESCE(EXCLUDED.phone,     mktplace_feira_userb2c.phone);

  -- ── Admins / outros ───────────────────────────────────────────────────────
  ELSE
    BEGIN
      INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type)
      VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', ''),
        v_user_type::user_role
      )
      ON CONFLICT (id) DO UPDATE SET
        email     = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_profiles.full_name);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.mktplace_feira_profiles (id, email, full_name)
      VALUES (new.id, new.email, COALESCE(new.raw_user_meta_data->>'full_name', ''))
      ON CONFLICT (id) DO NOTHING;
    END;
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Migra candidatos a franqueado que já tenham se cadastrado com o fluxo antigo
-- (gravados em profiles com user_type='franchise') para a tabela de partners,
-- para que apareçam na Aprovação de Franqueados.
INSERT INTO public.mktplace_feira_partners (id, email, full_name, phone, user_type, status)
SELECT p.id, p.email, p.full_name, NULL, 'franqueado', 'pending'
FROM public.mktplace_feira_profiles p
WHERE p.user_type::text = 'franchise'
ON CONFLICT (id) DO NOTHING;

-- Migra entregadores que já tenham se cadastrado com o fluxo antigo (gravados
-- em profiles com user_type='delivery') para a tabela de partners, para que
-- apareçam em admin/crm/delivery.
INSERT INTO public.mktplace_feira_partners (id, email, full_name, phone, user_type, status)
SELECT p.id, p.email, p.full_name, NULL, 'delivery', 'pending'
FROM public.mktplace_feira_profiles p
WHERE p.user_type::text = 'delivery'
ON CONFLICT (id) DO NOTHING;
