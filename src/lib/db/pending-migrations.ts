/**
 * Payload's D1 adapter runs `prodMigrations` on every cold start (table-exists check, migrations
 * table read, per-migration bookkeeping): dozens of D1 round-trips for every new isolate, even when
 * nothing is pending. This does ONE cheap read and only hands migrations to Payload when some are
 * actually missing, so a normal cold start costs a single query.
 *
 * `PAYLOAD_BOOT_MIGRATIONS`: `auto` (default) — migrate only if something is pending;
 * `off` — never migrate at boot (run migrations from your deploy pipeline instead);
 * `always` — Payload's stock behaviour.
 */

interface MigrationLike {
  name: string;
}

interface D1Like {
  prepare: (sql: string) => { all: () => Promise<{ results?: unknown[] }> };
}

export type BootMigrationMode = 'auto' | 'off' | 'always';

export function bootMigrationMode(raw = process.env['PAYLOAD_BOOT_MIGRATIONS']): BootMigrationMode {
  return raw === 'off' || raw === 'always' ? raw : 'auto';
}

export async function resolveProdMigrations<T extends MigrationLike>(
  migrations: T[],
  d1: D1Like,
  mode: BootMigrationMode = bootMigrationMode(),
): Promise<T[] | undefined> {
  if (mode === 'off') return undefined;
  if (mode === 'always') return migrations;

  try {
    const { results = [] } = await d1.prepare('SELECT name FROM payload_migrations').all();
    const applied = new Set(results.map((row) => (row as { name?: string }).name));
    return migrations.every((m) => applied.has(m.name)) ? undefined : migrations;
  } catch {
    // Table missing (fresh database) or unreadable: let Payload create it and migrate.
    return migrations;
  }
}
