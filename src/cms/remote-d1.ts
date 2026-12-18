import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { SQLiteAdapterArgs } from '@payloadcms/db-d1-sqlite';

type D1Binding = SQLiteAdapterArgs['binding'];

interface D1RawStatementResult {
  success: boolean;
  results?: {
    columns?: string[];
    rows?: unknown[][];
  };
  meta?: {
    duration?: number;
    size_after?: number;
    rows_read?: number;
    rows_written?: number;
    last_row_id?: number;
    changed_db?: boolean;
    changes?: number;
  };
}

interface CloudflareApiResponse<T> {
  success: boolean;
  result?: T;
  errors?: Array<{ code?: number; message?: string }>;
}

// D1 database name from `cloudflare.config.ts` (`bindings.d1({ name })`); override with CLOUDFLARE_D1_DATABASE_NAME / CLOUDFLARE_D1_DATABASE_ID.
const DEFAULT_D1_DATABASE_NAME = 'app-db';

function wranglerConfigPaths(): string[] {
  const home = os.homedir();
  return [
    path.join(home, 'AppData', 'Roaming', 'xdg.config', '.wrangler', 'config', 'default.toml'),
    path.join(home, '.wrangler', 'config', 'default.toml'),
    path.join(home, '.config', '.wrangler', 'config', 'default.toml'),
  ];
}

function readWranglerOAuthToken(): string | null {
  for (const cfgPath of wranglerConfigPaths()) {
    if (!existsSync(cfgPath)) continue;
    const toml = readFileSync(cfgPath, 'utf8');
    const tokenMatch = toml.match(/oauth_token\s*=\s*"([^"]+)"/);
    if (!tokenMatch?.[1]) continue;

    const expMatch = toml.match(/expiration_time\s*=\s*"([^"]+)"/);
    if (expMatch?.[1]) {
      const expiresAt = Date.parse(expMatch[1]);
      if (Number.isFinite(expiresAt) && expiresAt <= Date.now() + 60_000) {
        return null;
      }
    }
    return tokenMatch[1];
  }
  return null;
}

function resolveCloudflareToken(): string {
  const apiToken = process.env['CLOUDFLARE_API_TOKEN']?.trim();
  if (apiToken) return apiToken;

  const existing = readWranglerOAuthToken();
  if (existing) return existing;

  // Refresh wrangler OAuth token if missing or expired
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'whoami'], {
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  const refreshed = readWranglerOAuthToken();
  if (!refreshed) {
    throw new Error(
      'Cloudflare credentials not found. Set CLOUDFLARE_API_TOKEN or run `npx wrangler login`.',
    );
  }
  return refreshed;
}

async function resolveAccountId(token: string): Promise<string> {
  const fromEnv = process.env['CLOUDFLARE_ACCOUNT_ID']?.trim();
  if (fromEnv) return fromEnv;

  const res = await fetch('https://api.cloudflare.com/client/v4/accounts?per_page=10', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as CloudflareApiResponse<Array<{ id: string }>>;
  const id = data.result?.[0]?.id;
  if (!data.success || !id) {
    throw new Error(
      `Failed to resolve Cloudflare account ID: ${JSON.stringify(data.errors ?? data)}`,
    );
  }
  return id;
}

async function resolveDatabaseId(token: string, accountId: string): Promise<string> {
  const fromEnv = process.env['CLOUDFLARE_D1_DATABASE_ID']?.trim();
  if (fromEnv) return fromEnv;

  const name = process.env['CLOUDFLARE_D1_DATABASE_NAME']?.trim() || DEFAULT_D1_DATABASE_NAME;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database?name=${encodeURIComponent(name)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data = (await res.json()) as CloudflareApiResponse<Array<{ uuid: string; name: string }>>;
  const match = data.result?.find((db) => db.name === name);
  if (!data.success || !match) {
    throw new Error(
      `D1 database '${name}' not found. Deploy once to create it, or set CLOUDFLARE_D1_DATABASE_ID.`,
    );
  }
  return match.uuid;
}

function normalizeParam(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return Array.from(value);
  return value;
}

function normalizeMeta(meta?: D1RawStatementResult['meta']) {
  return {
    duration: meta?.duration ?? 0,
    size_after: meta?.size_after ?? 0,
    rows_read: meta?.rows_read ?? 0,
    rows_written: meta?.rows_written ?? 0,
    last_row_id: meta?.last_row_id ?? 0,
    changed_db: meta?.changed_db ?? false,
    changes: meta?.changes ?? 0,
  };
}

function rowsToObjects(columns: string[], rows: unknown[][]): Record<string, unknown>[] {
  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (col !== undefined) obj[col] = row[i];
    }
    return obj;
  });
}

/**
 * Lightweight remote D1 binding backed by Cloudflare's `/d1/database/{id}/raw` REST API.
 * Used exclusively by `scripts/migrate-remote.ts` during deploy so Workers never run
 * `prodMigrations` on cold starts.
 */
export async function createRemoteD1Binding(): Promise<D1Binding> {
  const token = resolveCloudflareToken();
  const accountId = await resolveAccountId(token);
  const databaseId = await resolveDatabaseId(token, accountId);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/raw`;

  async function executeRaw(sqlText: string, params: unknown[]): Promise<D1RawStatementResult> {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sql: sqlText,
        params: params.map(normalizeParam),
      }),
    });
    const payload = (await res.json()) as CloudflareApiResponse<D1RawStatementResult[]>;
    const first = payload.result?.[0];
    if (!res.ok || !payload.success || !first?.success) {
      const errMsg = payload.errors
        ?.map((e) => e.message)
        .filter(Boolean)
        .join('; ');
      throw new Error(errMsg || `Remote D1 query failed (${res.status}): ${sqlText.slice(0, 120)}`);
    }
    return first;
  }

  function makeStatement(sqlText: string, params: unknown[]) {
    const toObjectResult = async () => {
      const res = await executeRaw(sqlText, params);
      const columns = res.results?.columns ?? [];
      const rows = res.results?.rows ?? [];
      return {
        success: true as const,
        results: rowsToObjects(columns, rows),
        meta: normalizeMeta(res.meta),
      };
    };

    return {
      _sql: sqlText,
      _params: params,
      bind: (...nextParams: unknown[]) => makeStatement(sqlText, nextParams),
      all: () => toObjectResult(),
      run: () => toObjectResult(),
      first: async (colName?: string) => {
        const res = await toObjectResult();
        const firstRow = res.results[0];
        if (!firstRow) return null;
        if (colName !== undefined) return firstRow[colName] ?? null;
        return firstRow;
      },
      raw: async (options?: { columnNames?: boolean }) => {
        const res = await executeRaw(sqlText, params);
        const columns = res.results?.columns ?? [];
        const rows = res.results?.rows ?? [];
        if (options?.columnNames && columns.length > 0) {
          return [columns, ...rows];
        }
        return rows;
      },
    };
  }

  const binding = {
    prepare: (sqlText: string) => makeStatement(sqlText, []),
    batch: async (statements: Array<{ all: () => Promise<unknown> }>) => {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.all());
      }
      return results;
    },
    exec: async (sqlText: string) => {
      const res = await executeRaw(sqlText, []);
      return { count: 1, duration: res.meta?.duration ?? 0 };
    },
    dump: async () => new ArrayBuffer(0),
    withSession: () => binding,
  };

  return binding as unknown as D1Binding;
}
