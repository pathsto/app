// La base de los tests: una D1 local nueva (la misma que usa `wrangler dev`, con el SQLite de workerd), con las
// migraciones de api/migrations aplicadas por wrangler como en producción. Sin Docker ni cuentas.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export async function baseDePrueba(): Promise<{ d1: D1Database; cerrar: () => Promise<void> }> {
  const dir = mkdtempSync(join(tmpdir(), "pathsto-d1-"));
  const r = spawnSync(join(RAIZ, "node_modules", ".bin", "wrangler"), ["d1", "migrations", "apply", "DB", "--local", "--persist-to", dir], {
    cwd: RAIZ,
    encoding: "utf8",
    env: { ...process.env, CI: "1", WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" },
  });
  if (r.status !== 0) throw new Error(`no se pudieron aplicar las migraciones:\n${r.stdout}\n${r.stderr}`);
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: join(RAIZ, "wrangler.toml"), persist: { path: join(dir, "v3") } });
  return {
    d1: proxy.env.DB,
    cerrar: async () => {
      await proxy.dispose();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
