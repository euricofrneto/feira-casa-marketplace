FROM node:20-slim AS base
# Debian (glibc) instead of Alpine (musl): musl's DNS resolver has a
# well-known bug where lookups of external hosts intermittently fail
# ("fetch failed") when the container runs on a Docker Swarm overlay
# network — glibc's resolver does not have this issue.

# ── Dependencies ──────────────────────────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --legacy-peer-deps

# ── Builder ───────────────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# ⚠️ REGRA DE OURO — NÃO REVERTER (ver DEPLOY.md) ⚠️
# O Next.js grava o valor de variáveis NEXT_PUBLIC_* de forma PERMANENTE dentro
# do bundle compilado durante `npm run build` — inclusive em código de servidor,
# não só no bundle do navegador. Isso significa que definir essas variáveis no
# docker-stack.yml / Portainer em RUNTIME não tem NENHUM efeito: o valor que
# importa é o que existia durante o `docker build`. Por isso estes dois
# --build-arg são OBRIGATÓRIOS e NÃO devem ter um valor "dummy" de fallback —
# um fallback silencioso aqui produz uma imagem que sobe sem erro, mas com o
# Supabase inacessível em produção (é exatamente o bug que este bloco evita).
# Use sempre scripts/build-multiarch.sh, nunca um `docker build` manual sem
# esses --build-arg.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL

RUN if [ -z "$NEXT_PUBLIC_SUPABASE_URL" ]; then \
      echo "❌ ERRO FATAL: --build-arg NEXT_PUBLIC_SUPABASE_URL não foi passado."; \
      echo "   Este valor fica gravado para sempre no bundle do Next.js e NÃO pode"; \
      echo "   ser corrigido depois via variável de ambiente em runtime."; \
      echo "   Use scripts/build-multiarch.sh — veja DEPLOY.md."; \
      exit 1; \
    fi; \
    if [ -z "$NEXT_PUBLIC_SUPABASE_ANON_KEY" ]; then \
      echo "❌ ERRO FATAL: --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY não foi passado."; \
      echo "   Use scripts/build-multiarch.sh — veja DEPLOY.md."; \
      exit 1; \
    fi

RUN npm run build

# ── Runner ────────────────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN groupadd --system --gid 1001 nodejs \
 && useradd  --system --uid 1001 --gid nodejs nextjs

# Standalone output — apenas o necessário para rodar
COPY --from=builder /app/public                          ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static     ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
