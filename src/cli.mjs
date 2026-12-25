#!/usr/bin/env node
import fs from 'node:fs';
import { formatSql, lintSql } from './index.mjs';

const args = process.argv.slice(2);
const cmd = args[0];
const file = args[1];

if (!cmd || !file) {
  console.log('Usage: sqlcraft <format|lint> <query.sql> [--dialect postgres|mysql|sqlite]');
  process.exit(0);
}

const sql = fs.readFileSync(file, 'utf8');
if (cmd === 'format') {
  process.stdout.write(formatSql(sql));
  process.exit(0);
}
if (cmd === 'lint') {
  const dIdx = args.indexOf('--dialect');
  const dialect = dIdx !== -1 ? args[dIdx + 1] : 'postgres';
  const result = lintSql(sql, { dialect });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.issues.some((i) => i.severity === 'error') ? 1 : 0);
}
process.exit(1);
