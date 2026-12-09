import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FLUSH_TABLES } from '../services/api/systemApi';

const dir = join(__dirname, '../../../../database/migrations');

describe('flush covers every table', () => {
  const sql = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  const created = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS (?:public\.)?(\w+)/g)].map((m) => m[1]);
  // Users and roles are system configuration, not business data: a flush must never remove them
  const tables = created.filter((t) => t !== 'app_users' && t !== 'app_roles');

  it('the client fallback list includes every table', () => {
    for (const t of tables) expect(FLUSH_TABLES as readonly string[]).toContain(t);
  });

  it('the latest SQL flush function deletes from every table', () => {
    const latest = readdirSync(dir).filter((f) => /CREATE (OR REPLACE )?FUNCTION public\.flush_all_database_data/i.test(readFileSync(join(dir, f), 'utf8'))).sort().pop()!;
    const body = readFileSync(join(dir, latest), 'utf8');
    for (const t of tables) expect(body).toMatch(new RegExp(`DELETE FROM ${t}( WHERE true)?;`));
  });
});
