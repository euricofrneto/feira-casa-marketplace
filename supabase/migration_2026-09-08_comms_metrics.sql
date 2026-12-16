-- Nenhum e-mail de produção (confirmação de pedido via src/lib/notify.ts,
-- recuperação de senha/cadastro via src/app/api/auth/email-hook) jamais foi
-- gravado em mktplace_feira_email_logs — só o botão "Testar" de cada
-- provedor (src/app/api/email/send/route.ts) logava alguma coisa. Ou seja,
-- a aba "Histórico de Envios" só mostrava testes manuais, nunca o envio
-- real. Corrigido movendo o log pra dentro de sendEmail() (src/lib/email.ts),
-- chamado por todo mundo — e agora cada linha carrega qual template gerou
-- aquele envio/notificação, pra alimentar o novo dashboard de métricas.

alter table mktplace_feira_email_logs
  add column if not exists template_key text;

alter table mktplace_feira_notifications
  add column if not exists template_key text;

notify pgrst, 'reload schema';
