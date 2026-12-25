import { tokenizeSql } from './lexer.mjs';

const MAJOR_CLAUSES = new Set(['SELECT', 'FROM', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'VALUES', 'SET']);
const JOIN_PREFIXES = new Set(['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'JOIN']);

export function formatSql(sql) {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== 'comment');
  const lines = [];
  let line = '';
  let prev = null;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];

    if (tok.value === ';') {
      lines.push((line.trim() + ';'));
      line = '';
      prev = tok;
      continue;
    }

    const isClauseStart =
      tok.type === 'keyword' &&
      (MAJOR_CLAUSES.has(tok.value) ||
        (JOIN_PREFIXES.has(tok.value) && !(prev && JOIN_PREFIXES.has(prev.value))));

    if (isClauseStart && line.trim()) {
      lines.push(line.trim());
      line = JOIN_PREFIXES.has(tok.value) ? `  ${tok.value}` : tok.value;
    } else if (tok.value === 'AND' || tok.value === 'OR') {
      lines.push(line.trim());
      line = `  ${tok.value}`;
    } else {
      const noSpaceBefore = tok.value === ',' || tok.value === ')' || tok.value === '.' || tok.value === '::';
      const noSpaceAfter = prev && (prev.value === '(' || prev.value === '.' || prev.value === '::');
      if (!line || noSpaceBefore || noSpaceAfter) line += tok.value;
      else line += ` ${tok.value}`;
    }

    // Handle GROUP BY / ORDER BY smoothly
    if (tok.value === 'BY' && prev && (prev.value === 'GROUP' || prev.value === 'ORDER')) {
      prev = tok;
      continue;
    }
    if (tok.value === ',' && next && !['('].includes(next.value)) {
      lines.push(line.trim());
      line = ' ';
    }
    prev = tok;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.join('\n').replace(/\n\s+\n/g, '\n') + '\n';
}

export function extractTables(sql) {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== 'comment');
  const tables = new Set();
  for (let i = 0; i < tokens.length - 1; i++) {
    if (['FROM', 'JOIN', 'INTO', 'UPDATE', 'TABLE'].includes(tokens[i].value)) {
      const t = tokens[i + 1];
      if (t && (t.type === 'word' || t.type === 'ident') && !['SELECT', 'IF', 'EXISTS'].includes(t.value.toUpperCase())) {
        tables.add(t.value.replace(/["`]/g, ''));
      } else if (t && t.value === 'EXISTS' && tokens[i + 2]) {
        tables.add(tokens[i + 2].value.replace(/["`]/g, ''));
      }
    }
  }
  return Array.from(tables).sort();
}

export function lintSql(sql, { dialect = 'postgres' } = {}) {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== 'comment');
  const issues = [];
  const rawUpper = sql.toUpperCase();

  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].value === 'SELECT' && tokens[i + 1]?.value === '*') {
      issues.push({ rule: 'no-select-star', severity: 'warning', message: 'Avoid SELECT *; explicitly enumerate required columns.' });
    }
    if (tokens[i].value === 'SELECT' && tokens[i + 1]?.value === 'DISTINCT' && tokens[i + 2]?.value === '*') {
      issues.push({ rule: 'no-select-star', severity: 'warning', message: 'Avoid SELECT DISTINCT *.' });
    }
    if (tokens[i].value === 'NOT' && tokens[i + 1]?.value === 'IN') {
      issues.push({ rule: 'not-in-null-hazard', severity: 'warning', message: 'NOT IN returns zero rows if the subquery yields NULL; prefer NOT EXISTS.' });
    }
    if ((tokens[i].value === 'LIKE' || tokens[i].value === 'ILIKE') && tokens[i + 1]?.type === 'string' && tokens[i + 1].value.startsWith("'%")) {
      issues.push({ rule: 'leading-wildcard-like', severity: 'info', message: 'Leading wildcard LIKE prevents standard B-tree index usage.' });
    }
  }

  // Split statements by semicolon
  const statements = sql.split(';').map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    const u = stmt.toUpperCase().replace(/\s+/g, ' ');
    if (u.startsWith('DELETE ') && !u.includes(' WHERE ')) {
      issues.push({ rule: 'unsafe-delete', severity: 'error', message: 'DELETE statement without WHERE clause deletes all rows.' });
    }
    if (u.startsWith('UPDATE ') && !u.includes(' WHERE ')) {
      issues.push({ rule: 'unsafe-update', severity: 'error', message: 'UPDATE statement without WHERE clause mutates all rows.' });
    }
    if (u.startsWith('DROP TABLE ') || u.startsWith('TRUNCATE ')) {
      issues.push({ rule: 'destructive-ddl', severity: 'error', message: 'Destructive DDL (DROP TABLE / TRUNCATE) detected in migration.' });
    }
    if (dialect === 'postgres' && u.startsWith('CREATE INDEX ') && !u.includes(' CONCURRENTLY ')) {
      issues.push({ rule: 'pg-index-lock', severity: 'warning', message: 'Use CREATE INDEX CONCURRENTLY in PostgreSQL to avoid blocking writes.' });
    }
  }

  const joins = (rawUpper.match(/\bJOIN\b/g) || []).length;
  const selectStatements = statements.filter((s) => s.toUpperCase().startsWith('SELECT ') || s.toUpperCase().startsWith('WITH ')).length;
  const subqueries = Math.max(0, (rawUpper.match(/\bSELECT\b/g) || []).length - Math.max(1, selectStatements));
  const complexityScore = 1 + joins * 2 + subqueries * 3 + (rawUpper.includes('GROUP BY') ? 1 : 0) + (rawUpper.includes('ORDER BY') ? 1 : 0);

  return {
    issues,
    tables: extractTables(sql),
    complexityScore,
    dialect,
  };
}
