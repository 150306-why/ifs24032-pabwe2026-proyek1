import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

/**
 * Adapter database tipis di atas @libsql/client (Turso / file SQLite).
 * Antarmuka (dipakai seluruh aplikasi, mudah ditukar saat test):
 *   all(sql, args) -> array of object    get(sql, args) -> object | undefined
 *   run(sql, args) -> { changes, lastInsertRowid }
 *   tx(async (t) => ...) -> transaksi atomik, t punya all/get/run
 *   exec(sqlBanyakStatement), close()
 */
export function createDb({ url, authToken }) {
  if (url.startsWith('file:') && !url.includes(':memory:')) {
    fs.mkdirSync(path.dirname(url.slice('file:'.length)), { recursive: true });
  }
  const client = createClient({ url, authToken });

  const toObjects = (result) =>
    result.rows.map((row) => Object.fromEntries(result.columns.map((col, i) => [col, row[i]])));

  const bind = (runner) => ({
    async all(sql, args = []) {
      return toObjects(await runner.execute({ sql, args }));
    },
    async get(sql, args = []) {
      return (await this.all(sql, args))[0];
    },
    async run(sql, args = []) {
      const r = await runner.execute({ sql, args });
      return {
        changes: r.rowsAffected,
        lastInsertRowid: r.lastInsertRowid == null ? null : Number(r.lastInsertRowid),
      };
    },
  });

  return {
    ...bind(client),
    async tx(fn) {
      const t = await client.transaction('write');
      try {
        const out = await fn(bind(t));
        await t.commit();
        return out;
      } catch (err) {
        await t.rollback().catch(() => {});
        throw err;
      } finally {
        t.close();
      }
    },
    async exec(sql) {
      await client.executeMultiple(sql);
    },
    close() {
      client.close();
    },
  };
}
