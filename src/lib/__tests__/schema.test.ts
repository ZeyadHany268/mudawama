import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETUP_SQL } from '../sync';

const SRC = join(process.cwd(), 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

/** كل جدول التطبيق بيتكلم معاه فعلاً */
function queriedTables(): string[] {
  const names = new Set<string>();
  const patterns = [/fetchAll<[^>]*>\(\s*'([a-z_]+)'/g, /pushRows\(\s*'([a-z_]+)'/g, /\.from\(\s*'([a-z_]+)'/g];
  for (const { text } of files) {
    for (const re of patterns) {
      for (const m of text.matchAll(re)) names.add(m[1]);
    }
  }
  return [...names].sort();
}

const createdTables = [...SETUP_SQL.matchAll(/create table if not exists public\.([a-z_]+)/g)].map((m) => m[1]);

/** السياسة بتاعة الجدول: for all to authenticated، وقراءة وكتابة مقيدين بصاحب الصف */
function policyFor(table: string): RegExp {
  return new RegExp(
    `create policy\\s+[^\\n]*on public\\.${table}[^;]*?for all to authenticated` +
      `[^;]*?using \\(auth\\.uid\\(\\) = user_id\\)` +
      `[^;]*?with check \\(auth\\.uid\\(\\) = user_id\\)`
  );
}

describe('database schema', () => {
  it('finds the tables the app queries', () => {
    expect(queriedTables()).toContain('habits');
    expect(queriedTables()).toContain('entries');
  });

  it('creates every table the app queries, so a new table cannot ship uncreated', () => {
    for (const table of queriedTables()) {
      expect(createdTables, `the app queries ${table} but the setup SQL never creates it`).toContain(table);
    }
  });

  it('turns row level security on for every table', () => {
    for (const table of createdTables) {
      expect(SETUP_SQL, `${table} has no row level security`).toContain(
        `alter table public.${table} enable row level security`
      );
    }
  });

  it('gives every table an owner-only policy on read and on write', () => {
    for (const table of createdTables) {
      expect(SETUP_SQL, `${table} has no owner-only policy for authenticated`).toMatch(policyFor(table));
    }
  });

  it('takes the anonymous role away from every table', () => {
    for (const table of createdTables) {
      expect(SETUP_SQL, `${table} still grants something to anon`).toContain(
        `revoke all on table public.${table} from anon`
      );
    }
  });

  it('never ships a service role key', () => {
    for (const { path, text } of files) {
      expect(text, `${path} mentions a service role key`).not.toMatch(/service_role/);
    }
  });
});
