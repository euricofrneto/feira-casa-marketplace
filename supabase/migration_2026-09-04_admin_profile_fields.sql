-- Adiciona as colunas que src/app/api/admin-profile/route.ts (POST) já
-- tenta gravar em mktplace_feira_profiles, mas que nunca existiram na
-- tabela — por isso o upsert do perfil do admin sempre falhava com
-- "Could not find the 'birth_date' column..." (PGRST204), não só ao
-- trocar a foto (a foto só é o gatilho mais visível porque salva na hora).
alter table mktplace_feira_profiles
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists cidade text,
  add column if not exists estado text,
  add column if not exists cpf text,
  add column if not exists birth_date date,
  add column if not exists gender text;

notify pgrst, 'reload schema';
