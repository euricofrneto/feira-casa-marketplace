import 'server-only';
import Redis from 'ioredis';

// Em ambiente local, não temos a REDIS_URL do swarm. Podemos ignorar ou conectar ao localhost se houver um Redis rodando.
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Evita instanciar múltiplos clientes no hot reload do Next.js em dev
const globalForRedis = global as unknown as { redis: Redis };
export const redis = globalForRedis.redis || new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    // Se o redis estiver offline no dev (ex: sem docker), não queremos quebrar tudo
    if (times > 3) return null; // para de tentar
    return Math.min(times * 50, 2000);
  }
});

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis;

export async function rateLimit(
  identifier: string,
  limit: number = 5,
  windowSeconds: number = 60
): Promise<{ success: boolean; remaining: number }> {
  try {
    const key = `ratelimit:${identifier}`;
    
    const current = await redis.incr(key);
    if (current === 1) {
      await redis.expire(key, windowSeconds);
    }

    return {
      success: current <= limit,
      remaining: Math.max(0, limit - current)
    };
  } catch (error) {
    // Se o Redis falhar (ex: rodando local sem Redis), permitimos por padrão para não quebrar o app
    console.error('Rate Limit Redis Error:', error);
    return { success: true, remaining: 1 };
  }
}
