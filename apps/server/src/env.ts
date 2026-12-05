import { existsSync, readFileSync } from 'node:fs';

/**
 * Load KEY=value pairs from a .env file into process.env (without overriding real env vars).
 * Done in code rather than with `node --env-file` so it works on every Node version >= 20.
 */
export function loadEnvFile(file: string) {
  if (!existsSync(file)) return false;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
  return true;
}
