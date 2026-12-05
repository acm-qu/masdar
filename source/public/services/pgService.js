import pg from 'pg';

// 3 per lsnode worker keeps us well inside the account's 200-process limit.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });

export const query = (text, params) => pool.query(text, params).then((r) => r.rows);
export const run = (text, params) => pool.query(text, params).then((r) => r.rowCount);
export const closePool = () => pool.end();

// Normalized course code, matching the expression indexes in scripts/schema.sql.
export const normCode = (col) => `upper(replace(${col}, ' ', ''))`;
export const normalize = (code) => String(code).replace(/\s+/g, '').toUpperCase();

// Escape LIKE wildcards so user search text is matched literally.
export const likeTerm = (s) => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`;

// Builds "SET a = $2, b = $3" from a whitelist; $1 is reserved for the id.
export function buildSet(data, columns) {
  const sets = [];
  const values = [];
  for (const [key, col] of Object.entries(columns)) {
    if (data[key] === undefined) continue;
    values.push(data[key]);
    sets.push(`${col} = $${values.length + 1}`);
  }
  return { sql: sets.join(', '), values };
}
