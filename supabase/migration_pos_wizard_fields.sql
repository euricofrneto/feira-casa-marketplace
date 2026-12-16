-- O wizard "Novo Ponto de Venda" (src/app/portal/feirante/pos/page.tsx) captura
-- horario de funcionamento, tipo de ponto, modalidade de venda e periodicidade,
-- mas essas colunas nao existiam em mktplace_feira_pos: os dados eram digitados
-- e descartados silenciosamente no submit (createPosWizardAction nunca os incluia
-- no insert). O select de "Status" foi removido da UI porque conflita com o status
-- real (derivado da aprovacao do feirante em savePosAction/changeFeiranteStatusAction).

ALTER TABLE public.mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS schedule JSONB,
  ADD COLUMN IF NOT EXISTS fair_type TEXT,
  ADD COLUMN IF NOT EXISTS sale_mode TEXT,
  ADD COLUMN IF NOT EXISTS periodicity TEXT;

SELECT 'Colunas de horario/tipo/modalidade adicionadas em mktplace_feira_pos.' AS status;
