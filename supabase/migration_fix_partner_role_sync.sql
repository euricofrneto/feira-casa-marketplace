-- Corrige o trigger fn_sync_partner_to_producer() (criado em migration_pos_fk_fix.sql).
--
-- Bug: ao atualizar mktplace_feira_partners.status (ex.: aprovar um feirante),
-- o trigger AFTER UPDATE tenta inserir/garantir uma linha em
-- mktplace_feira_profiles, convertendo user_type para o enum user_role.
-- A conversão só tratava o valor legado 'partner' -> 'feirante'; qualquer
-- feirante com user_type = 'vendor' (ou 'lojista') falha com
-- "invalid input value for enum user_role: vendor", o que aborta a
-- transação inteira e faz o UPDATE de status parecer bem-sucedido no
-- código (nenhum erro era checado antes) mas não persistir nada.
--
-- Seguro rodar múltiplas vezes (CREATE OR REPLACE FUNCTION).

CREATE OR REPLACE FUNCTION public.fn_sync_partner_to_producer()
RETURNS TRIGGER AS $$
BEGIN
  -- Ensure profile exists
  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.business_name, NEW.full_name, 'Feirante'),
    (CASE
       WHEN NEW.user_type::text IN ('partner', 'vendor', 'lojista') THEN 'feirante'
       ELSE COALESCE(NEW.user_type::text, 'feirante')
     END)::user_role,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  -- Ensure producer exists
  INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.business_name, NEW.full_name, 'Minha Banca'),
    CASE WHEN NEW.status = 'approved' THEN 'approved' ELSE 'pending' END,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

SELECT 'fn_sync_partner_to_producer() atualizado — vendor/lojista agora mapeiam para feirante.' AS status;
