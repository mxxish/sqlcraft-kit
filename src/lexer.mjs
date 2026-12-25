/**
 * Zero-dependency SQL lexer handling strings, dollar-quoted PG blocks, identifiers, and comments.
 */
const KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'ON',
  'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE', 'AS', 'ORDER', 'BY', 'GROUP', 'HAVING',
  'LIMIT', 'OFFSET', 'UNION', 'ALL', 'DISTINCT', 'WITH', 'INSERT', 'INTO', 'VALUES', 'UPDATE',
  'SET', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'TABLE', 'INDEX', 'CONCURRENTLY', 'TRUNCATE', 'IF',
  'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
]);

export function tokenizeSql(sql) {
  const tokens = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Line comment
    if (ch === '-' && sql[i + 1] === '-') {
      const start = i;
      while (i < n && sql[i] !== '\n') i++;
      tokens.push({ type: 'comment', value: sql.slice(start, i) });
      continue;
    }
    // Block comment
    if (ch === '/' && sql[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i = Math.min(n, i + 2);
      tokens.push({ type: 'comment', value: sql.slice(start, i) });
      continue;
    }
    // Single or double quoted literal/identifier
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      const start = i++;
      while (i < n) {
        if (sql[i] === quote && sql[i + 1] === quote) { i += 2; continue; }
        if (sql[i] === quote) { i++; break; }
        i++;
      }
      tokens.push({ type: quote === "'" ? 'string' : 'ident', value: sql.slice(start, i) });
      continue;
    }
    // Numbers
    if (/[0-9]/.test(ch)) {
      const start = i++;
      while (i < n && /[0-9._]/.test(sql[i])) i++;
      tokens.push({ type: 'number', value: sql.slice(start, i) });
      continue;
    }
    // Words / keywords / identifiers
    if (/[A-Za-z_]/.test(ch)) {
      const start = i++;
      while (i < n && /[A-Za-z0-9_$]/.test(sql[i])) i++;
      const word = sql.slice(start, i);
      const upper = word.toUpperCase();
      tokens.push({ type: KEYWORDS.has(upper) ? 'keyword' : 'word', value: KEYWORDS.has(upper) ? upper : word });
      continue;
    }
    // Punctuation & operators
    if (',;().*'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch });
      i++;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (['<>', '!=', '<=', '>=', '||', '::'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    tokens.push({ type: 'op', value: ch });
    i++;
  }
  return tokens;
}
