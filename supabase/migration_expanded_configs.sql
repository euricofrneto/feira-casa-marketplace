-- Migration: Integração Uber Eats e Rappi
-- Executar no Supabase SQL Editor

-- 1. Uber Eats
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ubereats',
  'https://api.uber.com',
  '[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Content-Type", "value": "application/x-www-form-urlencoded"}
  ]'::jsonb,
  '[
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
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 2. Rappi
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'rappi',
  'https://microservices.dev.rappi.com',
  '[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "audience", "value": "https://int-public-api-v2/api"},
    {"name": "Content-Type", "value": "application/json"}
  ]'::jsonb,
  '[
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
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;
