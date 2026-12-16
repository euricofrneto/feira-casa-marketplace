-- Uber Eats Sandbox — atualiza credenciais e endpoint de autenticação correto
-- O token sandbox usa sandbox-login.uber.com (diferente do base_url da API).
-- logistics.ts já resolve isso: endpoints que começam com "http" são usados como URL absoluta.

UPDATE public.mktplace_feira_integration_configs
SET
  base_url = 'https://api.uber.com',
  global_headers = $$[
    {"name": "client_id",     "value": "tQbaEIdw5OGkad2ksk4QUwIcyI6sW-AB"},
    {"name": "client_secret", "value": "9QeqN7zfA7iOwLmFd7_YckQ2Y8Zn_yAoIkQtOeDh"},
    {"name": "Content-Type",  "value": "application/x-www-form-urlencoded"}
  ]$$::jsonb,
  requests = $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0 Sandbox)",
      "method": "POST",
      "endpoint": "https://sandbox-login.uber.com/oauth/v2/token",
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
    },
    {
      "id": "cancel-order",
      "name": "Cancelar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/cancel",
      "bodyTemplate": "{\"reason\": \"{reason}\"}"
    }
  ]$$::jsonb,
  auth_token       = NULL,
  token_expires_at = NULL,
  updated_at       = NOW()
WHERE platform_id = 'ubereats';
