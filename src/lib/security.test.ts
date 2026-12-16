import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Leak-check ESTÁTICO: lê o código-fonte como texto e procura padrões que
// indicam vazamento de credenciais/dados sensíveis pro bundle do navegador.
// NÃO é uma simulação de SSR real (isso exigiria subir o app e inspecionar o
// payload __NEXT_DATA__/streams do React Server Components — infraestrutura
// bem maior, fora do escopo agora). É uma rede de segurança mais barata:
// pega regressão de "supabaseAdmin/database.ts importado num Client
// Component" antes mesmo de rodar lint ou build.

const SRC_DIR = path.join(__dirname, '..');

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

function isClientComponent(content: string): boolean {
  // 'use client' precisa ser a primeira linha "de código" do arquivo
  // (comentários/linhas em branco antes são ok).
  const firstStatement = content
    .split(/\r?\n/)
    .find((line) => line.trim() !== '' && !line.trim().startsWith('//'));
  return !!firstStatement && /^['"]use client['"];?$/.test(firstStatement.trim());
}

// Import de VALOR (não `import type {...}` nem `import { type X }` — os
// dois jeitos de fazer import só-de-tipo em TS, que somem em tempo de
// compilação e nunca chegam no bundle) de um determinado módulo.
function importsValueFrom(content: string, moduleSpecifier: string): boolean {
  const escaped = moduleSpecifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dynamicRe = new RegExp(`await\\s+import\\(['"]${escaped}['"]\\)`);
  if (dynamicRe.test(content)) return true;

  const importRe = new RegExp(`import\\s+(type\\s+)?\\{([^}]*)\\}\\s*from\\s*['"]${escaped}['"]`, 'gm');
  let match: RegExpExecArray | null;
  while ((match = importRe.exec(content)) !== null) {
    const isTypeOnlyStatement = !!match[1];
    if (isTypeOnlyStatement) continue;
    const names = match[2].split(',').map((s) => s.trim()).filter(Boolean);
    const hasValueImport = names.some((n) => !n.startsWith('type '));
    if (hasValueImport) return true;
  }
  return false;
}

describe('Isolamento server-only (leak-check estático)', () => {
  it('src/lib/supabaseAdmin.ts começa com \'server-only\' (trava supabaseAdmin fora do servidor)', () => {
    const content = fs.readFileSync(path.join(SRC_DIR, 'lib/supabaseAdmin.ts'), 'utf-8');
    expect(content.trimStart().startsWith("import 'server-only'")).toBe(true);
  });

  it('src/lib/database.ts começa com \'server-only\'', () => {
    const content = fs.readFileSync(path.join(SRC_DIR, 'lib/database.ts'), 'utf-8');
    expect(content.trimStart().startsWith("import 'server-only'")).toBe(true);
  });

  it('nenhum Client Component em src/app ou src/components importa supabaseAdmin ou @/lib/database por valor', () => {
    const files = [
      ...walk(path.join(SRC_DIR, 'app'), ['.ts', '.tsx']),
      ...walk(path.join(SRC_DIR, 'components'), ['.ts', '.tsx']),
    ];

    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (!isClientComponent(content)) continue;
      if (
        importsValueFrom(content, '@/lib/supabaseAdmin') ||
        importsValueFrom(content, '@/lib/database')
      ) {
        offenders.push(path.relative(SRC_DIR, file));
      }
    }

    expect(offenders).toEqual([]);
  });

  it('fetchPublicFeirantesCatalogAction (feirante.ts) não volta a expor mktplace_feira_partners inteiro pro catálogo público', () => {
    // Regressão específica já corrigida nesta sessão: essa action alimenta
    // /feirantes (página pública) e não pode voltar a fazer select('*') ou
    // puxar colunas sensíveis (cpf_cnpj, pix_key, financial_status etc.)
    // da tabela de parceiros/produtores.
    const content = fs.readFileSync(path.join(SRC_DIR, 'actions/feirante.ts'), 'utf-8');
    const start = content.indexOf('export async function fetchPublicFeirantesCatalogAction');
    expect(start).toBeGreaterThan(-1);
    const end = content.indexOf('\nexport async function', start + 1);
    const fnBody = content.slice(start, end === -1 ? undefined : end);

    expect(fnBody).not.toMatch(/\.select\(\s*['"]\*['"]\s*\)/);
    const sensitiveFields = ['cpf_cnpj', 'pix_key', 'financial_status', 'risk_level', 'rejection_reason', 'credit_limit', 'signup_ip'];
    for (const field of sensitiveFields) {
      expect(fnBody).not.toContain(field);
    }
  });
});

// ── Verificações em todo o src (leitura de segredo + alcance a partir de 'use client') ──

const ALL_FILES = walk(SRC_DIR, ['.ts', '.tsx']).filter((f) => !f.endsWith('.test.ts'));
const CONTENT = new Map(ALL_FILES.map((f) => [f, fs.readFileSync(f, 'utf-8')]));

// Variáveis que nunca podem existir no navegador (sem prefixo NEXT_PUBLIC_).
const RESTRICTED_ENV = /process\.env\.(SUPABASE_SERVICE_ROLE_KEY|WP_DB_[A-Z]+|REDIS_URL)\b/;

const stripComments = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const hasServerOnly = (c: string) => /^\s*import\s+['"]server-only['"]/m.test(c);
const isServerAction = (c: string) => /^\s*['"]use server['"]/.test(stripComments(c).trimStart());

function isSensitive(file: string, content: string): boolean {
  const code = stripComments(content);
  return RESTRICTED_ENV.test(code) || /from\s+['"]@\/lib\/supabaseAdmin['"]/.test(code) || file.endsWith(path.join('lib', 'supabaseAdmin.ts'));
}

// Imports que chegam ao bundle: ignora `import type` e `import { type X }` quando só há tipos.
function valueImports(file: string, content: string): string[] {
  const out: string[] = [];
  const re = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    if (m[1]) continue; // import type / export type
    const clause = m[2];
    if (clause && /^\{[\s\S]*\}$/.test(clause.trim())) {
      const names = clause.trim().slice(1, -1).split(',').map((n) => n.trim()).filter(Boolean);
      if (names.length > 0 && names.every((n) => n.startsWith('type '))) continue;
    }
    const spec = m[3] ?? m[4];
    let base: string | null = null;
    if (spec.startsWith('@/')) base = path.join(SRC_DIR, spec.slice(2));
    else if (spec.startsWith('.')) base = path.resolve(path.dirname(file), spec);
    if (!base) continue;
    const hit = [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find((c) => CONTENT.has(c));
    if (hit) out.push(hit);
  }
  return out;
}

describe('Isolamento server-only em todo o src', () => {
  it("todo módulo que lê segredo (service role, WP_DB_*, REDIS_URL) ou importa supabaseAdmin começa com import 'server-only'", () => {
    const missing = ALL_FILES
      .filter((f) => isSensitive(f, CONTENT.get(f)!))
      .filter((f) => !hasServerOnly(CONTENT.get(f)!))
      .map((f) => path.relative(SRC_DIR, f).split(path.sep).join('/'));
    expect(missing).toEqual([]);
  });

  it("nenhum 'use client' alcança, direta ou indiretamente, um módulo com segredo (exceto via Server Action)", () => {
    const sensitive = new Set(ALL_FILES.filter((f) => isSensitive(f, CONTENT.get(f)!)));
    const clients = ALL_FILES.filter((f) => isClientComponent(CONTENT.get(f)!));
    const leaks: string[] = [];

    for (const client of clients) {
      const seen = new Set<string>([client]);
      const stack: Array<[string, string[]]> = [[client, [path.relative(SRC_DIR, client)]]];
      while (stack.length) {
        const [current, trail] = stack.pop()!;
        for (const dep of valueImports(current, CONTENT.get(current)!)) {
          if (seen.has(dep)) continue;
          seen.add(dep);
          if (isServerAction(CONTENT.get(dep)!)) continue; // o cliente só recebe um stub de chamada ao servidor
          if (sensitive.has(dep)) { leaks.push([...trail, path.relative(SRC_DIR, dep)].join(' -> ')); continue; }
          stack.push([dep, [...trail, path.relative(SRC_DIR, dep)]]);
        }
      }
    }
    expect(leaks).toEqual([]);
  });

  it('nenhuma variável NEXT_PUBLIC_* tem nome de segredo (SECRET, SERVICE, PRIVATE, PASSWORD, TOKEN)', () => {
    const bad = ALL_FILES.filter((f) => /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|SERVICE|PRIVATE|PASSWORD|TOKEN)/.test(CONTENT.get(f)!));
    expect(bad.map((f) => path.relative(SRC_DIR, f))).toEqual([]);
  });

  it('Dockerfile, workflow e script de build só passam NEXT_PUBLIC_SUPABASE_* como build-arg (segredo em build-arg fica nas camadas da imagem)', () => {
    const root = path.join(SRC_DIR, '..');
    for (const f of ['Dockerfile', '.github/workflows/ci-cd.yml', 'scripts/build-multiarch.sh']) {
      const lines = fs.readFileSync(path.join(root, f), 'utf-8').split(/\r?\n/);
      const bad = lines.filter((l) => /(^\s*ARG\s|build-arg)/i.test(l) && /(SERVICE_ROLE|SECRET|PASSWORD|TOKEN)/i.test(l));
      expect(bad, f).toEqual([]);
    }
  });
});
