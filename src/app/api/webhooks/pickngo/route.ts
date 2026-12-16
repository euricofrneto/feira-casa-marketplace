import { NextRequest } from 'next/server';
import { POST as logisticsWebhookPost } from '@/app/api/webhooks/logistics/[platform]/route';

export async function POST(request: NextRequest) {
  return logisticsWebhookPost(request, {
    params: Promise.resolve({ platform: 'pickngo' }),
  });
}
