-- Script de Correções e Integrações (Versão Final Estável)
-- 1. Corrigir recursão infinita na tabela de perfis
DROP POLICY IF EXISTS "Admin vê tudo" ON public.mktplace_feira_profiles;
CREATE POLICY "Admin vê tudo" ON public.mktplace_feira_profiles 
FOR ALL USING (
  (SELECT (auth.jwt() ->> 'user_metadata')::jsonb ->> 'user_type') = 'admin'
);

-- 2. Limpeza e Padronização da tabela delivery_zones
-- Removemos a antiga apenas se a nova já estiver estabelecida
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'mktplace_feira_delivery_zones') THEN
        DROP TABLE IF EXISTS public.delivery_zones CASCADE;
    END IF;
END $$;

-- 3. Garantir que a tabela de configurações de integração existe
CREATE TABLE IF NOT EXISTS public.mktplace_feira_integration_configs (
  platform_id       TEXT        PRIMARY KEY,
  base_url          TEXT,
  global_headers    JSONB       DEFAULT '[]',
  requests          JSONB       DEFAULT '[]',
  auth_token        TEXT,
  token_expires_at  TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_integration_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_integrations" ON public.mktplace_feira_integration_configs;
CREATE POLICY "allow_all_integrations" ON public.mktplace_feira_integration_configs FOR ALL USING (true);

-- 4. Inserção do iFood (Versão Partner API)
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ifood',
  'https://api.ifood.com.br',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Merchant-id", "value": ""},
    {"name": "Content-Type", "value": "application/json"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (Obter Token)",
      "method": "POST",
      "endpoint": "/oauth/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=partner/request"
    },
    {
      "id": "search-city",
      "name": "Buscar Cidade",
      "method": "GET",
      "endpoint": "/country/BR/cities",
      "bodyTemplate": "q={cidade}"
    },
    {
      "id": "search-neighborhood",
      "name": "Buscar Bairro",
      "method": "GET",
      "endpoint": "/country/BR/cities/{cityId}/neighborhoods",
      "bodyTemplate": "q={bairro}"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas (Ativas)",
      "method": "GET",
      "endpoint": "/partner/stores",
      "bodyTemplate": "status=ONLINE&page={pagina}&size={tamanho}"
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/partner/order/{orderId}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/accept",
      "bodyTemplate": ""
    },
    {
      "id": "reject-order",
      "name": "Rejeitar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/reject",
      "bodyTemplate": "{\"reason\": \"{motivo}\"}"
    },
    {
      "id": "order-ready",
      "name": "Marcar como Pronto",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/ready",
      "bodyTemplate": ""
    },
    {
      "id": "cancel-order",
      "name": "Cancelar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/cancel",
      "bodyTemplate": "{\"code\": \"{codigo}\"}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 5. Uber Eats
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ubereats',
  'https://api.uber.com',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Content-Type", "value": "application/x-www-form-urlencoded"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0)",
      "method": "POST",
      "endpoint": "/oauth/v2/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=eats.store%20eats.order"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/v1/eats/stores",
      "bodyTemplate": ""
    },
    {
      "id": "get-store-status",
      "name": "Consultar Status da Loja",
      "method": "GET",
      "endpoint": "/v1/eats/store/{store_id}/status",
      "bodyTemplate": ""
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/v1/delivery/order/{order_id}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/accept",
      "bodyTemplate": "{\"accepted_by\": \"Feira.Casa\"}"
    },
    {
      "id": "order-ready",
      "name": "Pedido Pronto (Ready)",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/ready",
      "bodyTemplate": "{}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 6. Rappi
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'rappi',
  'https://microservices.dev.rappi.com',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "audience", "value": "https://int-public-api-v2/api"},
    {"name": "Content-Type", "value": "application/json"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth Token)",
      "method": "POST",
      "endpoint": "https://rests-integrations-dev.auth0.com/oauth/token",
      "bodyTemplate": "{\"client_id\": \"{client_id}\", \"client_secret\": \"{client_secret}\", \"audience\": \"{audience}\", \"grant_type\": \"client_credentials\"}"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/stores-pa",
      "bodyTemplate": ""
    },
    {
      "id": "get-orders",
      "name": "Listar Novos Pedidos",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders",
      "bodyTemplate": ""
    },
    {
      "id": "take-order",
      "name": "Assumir/Preparar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/take/{cookingTime}",
      "bodyTemplate": ""
    },
    {
      "id": "ready-order",
      "name": "Pedido Pronto para Coleta",
      "method": "POST",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/ready-for-pickup",
      "bodyTemplate": ""
    },
    {
      "id": "reject-order",
      "name": "Rejeitar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/reject",
      "bodyTemplate": "{\"reason\": \"{reason}\"}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;
