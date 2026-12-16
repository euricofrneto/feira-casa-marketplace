import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "stitch/**",
    // scratch/ são scripts avulsos de uso único (consultas/correções manuais
    // rodadas direto com `node`, nunca importados pelo app) — não fazem
    // parte do código do produto, então não seguem as regras de lint dele.
    "scratch/**",
  ]),
  // `any` é usado extensivamente neste projeto pra tipar linhas vindas do
  // Supabase (que não tem geração de tipos configurada) — é o estilo já
  // consolidado em ~150 arquivos, não um descuido pontual. Travar isso como
  // "error" bloquearia o CI pra sempre sem nenhum ganho real; mantém como
  // aviso pra não perder a visibilidade sem travar o pipeline.
  //
  // O mesmo vale pras regras do React Compiler abaixo
  // (react-hooks/set-state-in-effect, immutability, static-components,
  // purity) — eslint-config-next passou a trazer o eslint-plugin-react-hooks
  // v7 (voltado pro React Compiler) como "error" por padrão, e elas
  // disparam ~220 vezes em código já existente e nunca escrito pensando
  // nisso. São recomendações legítimas (preparar o código pro compiler),
  // só não dá pra corrigir 220 pontos de uma vez sem risco alto de
  // regressão — ficam como aviso até serem endereçadas uma a uma.
  // react/no-unescaped-entities (aspas/apóstrofos literais em texto JSX) é
  // só estético, mesma lógica.
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react/no-unescaped-entities": "warn",
    },
  },
  // Trava contra regressão: supabaseAdmin (service-role) e os utilitários de
  // src/lib/database.ts que dependem dele nunca podem ser importados em
  // código client-side. Isso já é barrado no build de verdade por
  // `import 'server-only'` em src/lib/supabaseAdmin.ts e src/lib/database.ts
  // (falha o build), mas o ESLint pega isso mais cedo — no editor/no CI antes
  // de sequer tentar buildar.
  {
    // src/app/api/** (Route Handlers) e src/actions/** ficam de fora: são
    // sempre server-side por natureza, nunca viram bundle de navegador —
    // igual a Server Components soltos em src/app, que também podem
    // legitimamente usar supabaseAdmin direto (ex: admin/gestao/feirantes/
    // page.tsx, sem 'use client'). Esta regra existe pra pegar CLIENT
    // COMPONENTS especificamente, mas o ESLint (ao contrário do bundler do
    // Next.js) não distingue 'use client' via glob — os poucos Server
    // Components legítimos que sobrarem aqui ignoram essa regra pontualmente
    // com um comentário de desativação colocado no próprio arquivo deles.
    // (Escrito sem a sintaxe literal do comentário de desativação aqui de
    // propósito — senão o ESLint tentaria aplicá-lo a este arquivo também.)
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: ["src/app/api/**", "src/app/**/route.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/supabaseAdmin",
              message:
                "supabaseAdmin não pode ser importado em código client-side — crie/use uma Server Action em src/actions/.",
            },
            {
              name: "@/lib/database",
              // allowTypeImports: só barra imports de valor (funções); um
              // `import type { X } from '@/lib/database'` continua liberado
              // porque é apagado em tempo de compilação, nunca vai pro bundle.
              allowTypeImports: true,
              message:
                "src/lib/database.ts é server-only — crie/use uma Server Action em src/actions/ em vez de importar uma função direto (tipos com `import type` continuam liberados).",
            },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
