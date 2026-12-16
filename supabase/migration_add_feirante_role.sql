-- Adiciona o perfil "Feirante" na tabela de roles com permissões padrão
INSERT INTO public.mktplace_feira_roles (name, description, color, permissions, is_active)
VALUES (
  'Feirante',
  'Acesso ao portal do feirante: gerenciamento de produtos, feiras e perfil.',
  '#ea580c',
  '{
    "dashboard":     { "view": true,  "create": false, "edit": false, "delete": false },
    "usuarios":      { "view": false, "create": false, "edit": false, "delete": false },
    "feirantes":     { "view": true,  "create": true,  "edit": true,  "delete": false },
    "logistica":     { "view": true,  "create": false, "edit": false, "delete": false },
    "financeiro":    { "view": true,  "create": false, "edit": false, "delete": false },
    "marketing":     { "view": true,  "create": true,  "edit": true,  "delete": false },
    "configuracoes": { "view": false, "create": false, "edit": false, "delete": false }
  }',
  true
)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  color = EXCLUDED.color,
  permissions = EXCLUDED.permissions,
  is_active = EXCLUDED.is_active;
