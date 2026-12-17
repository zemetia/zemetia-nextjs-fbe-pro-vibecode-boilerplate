import { describe, expect, it, vi } from 'vitest';

import { bootMigrationMode, resolveProdMigrations } from './pending-migrations';

const migrations = [{ name: 'a' }, { name: 'b' }];
const d1 = (rows: { name: string }[] | Error) => ({
  prepare: vi.fn(() => ({
    all: async () => {
      if (rows instanceof Error) throw rows;
      return { results: rows };
    },
  })),
});

describe('resolveProdMigrations', () => {
  it('skips Payload migrate when everything is applied (one query only)', async () => {
    const db = d1([{ name: 'a' }, { name: 'b' }]);
    expect(await resolveProdMigrations(migrations, db, 'auto')).toBeUndefined();
    expect(db.prepare).toHaveBeenCalledTimes(1);
  });

  it('hands migrations to Payload when one is pending or the table is missing', async () => {
    expect(await resolveProdMigrations(migrations, d1([{ name: 'a' }]), 'auto')).toBe(migrations);
    expect(await resolveProdMigrations(migrations, d1(new Error('no such table')), 'auto')).toBe(
      migrations,
    );
  });

  it('honours off / always without touching the database', async () => {
    const db = d1([]);
    expect(await resolveProdMigrations(migrations, db, 'off')).toBeUndefined();
    expect(await resolveProdMigrations(migrations, db, 'always')).toBe(migrations);
    expect(db.prepare).not.toHaveBeenCalled();
  });

  it('parses the env flag', () => {
    expect(bootMigrationMode('off')).toBe('off');
    expect(bootMigrationMode('always')).toBe('always');
    expect(bootMigrationMode(undefined)).toBe('auto');
  });
});
