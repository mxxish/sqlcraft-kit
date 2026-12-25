# sqlcraft-kit

Zero-dependency **SQL Lexer, Deterministic Formatter, Static Analyzer, Table Extractor & Migration Safety Linter** for PostgreSQL, MySQL, and SQLite.

## Usage

```bash
node src/cli.mjs format query.sql
node src/cli.mjs lint migration.sql --dialect postgres
npm test
```

## Lint Rules

- `no-select-star` — flags `SELECT *` and `SELECT DISTINCT *`.
- `unsafe-delete` / `unsafe-update` — flags mutations without `WHERE`.
- `destructive-ddl` — flags `DROP TABLE` and `TRUNCATE`.
- `not-in-null-hazard` — warns about `NOT IN` nullability semantics.
- `leading-wildcard-like` — warns about unindexable `LIKE '%...'`.
- `pg-index-lock` — recommends `CREATE INDEX CONCURRENTLY` for PostgreSQL.

## License

MIT — see [LICENSE](LICENSE).
