import assert from 'node:assert/strict';
import test from 'node:test';
import { extractTables, formatSql, lintSql, tokenizeSql } from '../src/index.mjs';

test('lexer handles comments, escaped strings, and identifiers', () => {
  const toks = tokenizeSql("SELECT 'it''s', \"user_id\" FROM users -- trailing\n/* block */ WHERE id = 42;");
  assert.ok(toks.some((t) => t.type === 'string' && t.value === "'it''s'"));
  assert.ok(toks.some((t) => t.type === 'ident' && t.value === '"user_id"'));
  assert.equal(toks.filter((t) => t.type === 'comment').length, 2);
});

test('formatSql is deterministic and idempotent', () => {
  const messy = 'select id, email from users left join orders on users.id = orders.user_id where users.active = 1 and orders.total > 50 order by users.id desc;';
  const f1 = formatSql(messy);
  const f2 = formatSql(f1);
  assert.equal(f1, f2);
  assert.match(f1, /^SELECT\b/m);
  assert.match(f1, /^FROM users/m);
});

test('lintSql catches unsafe writes, SELECT *, PG index locks, and extracts tables', () => {
  const sql = `
    SELECT * FROM customers c JOIN orders o ON c.id = o.customer_id WHERE c.email LIKE '%@gmail.com' AND c.id NOT IN (SELECT user_id FROM banned);
    DELETE FROM temp_events;
    CREATE INDEX idx_orders_date ON orders (created_at);
  `;
  const report = lintSql(sql, { dialect: 'postgres' });
  const rules = new Set(report.issues.map((i) => i.rule));
  assert.ok(rules.has('no-select-star'));
  assert.ok(rules.has('leading-wildcard-like'));
  assert.ok(rules.has('not-in-null-hazard'));
  assert.ok(rules.has('unsafe-delete'));
  assert.ok(rules.has('pg-index-lock'));
  assert.deepEqual(report.tables, ['banned', 'customers', 'orders', 'temp_events']);
  assert.ok(report.complexityScore > 3);
});
