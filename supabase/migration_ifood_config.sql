-- Migration: Integração iFood Merchant API
-- Executar no Supabase SQL Editor

-- Inserir/Atualizar configuração completa do iFood
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ifood',
  'https://merchant-api.ifood.com.br',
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
      "endpoint": "/authentication/v1.0/oauth/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}"
    },
    {
      "id": "list-merchants",
      "name": "Listar Lojas (Merchants)",
      "method": "GET",
      "endpoint": "/merchant/v1.0/merchants",
      "bodyTemplate": ""
    },
    {
      "id": "get-events",
      "name": "Polling de Eventos",
      "method": "GET",
      "endpoint": "/events/v1.0/events:polling",
      "bodyTemplate": ""
    },
    {
      "id": "ack-events",
      "name": "Confirmar Recebimento (ACK)",
      "method": "POST",
      "endpoint": "/events/v1.0/events/acknowledgment",
      "bodyTemplate": "{events}"
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/order/v1.0/orders/{orderId}",
      "bodyTemplate": ""
    },
    {
      "id": "confirm-order",
      "name": "Confirmar Pedido",
      "method": "POST",
      "endpoint": "/order/v1.0/orders/{orderId}/confirm",
      "bodyTemplate": ""
    },
    {
      "id": "dispatch-order",
      "name": "Despachar Pedido",
      "method": "POST",
      "endpoint": "/order/v1.0/orders/{orderId}/dispatch",
      "bodyTemplate": ""
    },
    {
      "id": "request-driver",
      "name": "Solicitar Entregador (Shipping)",
      "method": "POST",
      "endpoint": "/shipping/v1.0/merchants/{merchantId}/orders",
      "bodyTemplate": "{payload}"
    }
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;
