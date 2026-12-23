import { createRequire } from "node:module";
import { createReadStream } from "node:fs";
import { ACCOUNT_API_PROXY_PREFIX } from "./account-api-proxy.mjs";

/*
 * `vite dev` with the Bongo Cat assets imported here (pnpm bongo:import): the
 * page gets those, also while the rest of the account API is the live one,
 * which may have an older import. Must come before accountApiProxy.
 */
export function localBongo() {
  const assets = createRequire(import.meta.url)("../server/services/bongoAssets.cjs");
  const base = `${ACCOUNT_API_PROXY_PREFIX}/bongo`;
  return {
    name: "local-bongo",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url ?? "/", "http://localhost");
        const catalog = req.method === "GET" && pathname.startsWith(`${base}/`) && assets.publicCatalog();
        if (!catalog) return next();
        if (pathname === `${base}/catalog`) {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-cache");
          return res.end(JSON.stringify(catalog));
        }
        // The names behind the pictures this serves anyway (hub → Bongo Cat → Files).
        if (pathname === `${base}/admin/files`) {
          return assets.listFiles().then((files) => {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(files));
          }, next);
        }
        if (!pathname.startsWith(`${base}/t/`)) return next();
        const file = assets.texturePath(decodeURIComponent(pathname.slice(base.length + 3)));
        if (!file) return next();
        res.setHeader("Content-Type", /\.(ttf|otf)$/i.test(file) ? `font/${file.slice(-3).toLowerCase()}` : "image/png");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        return createReadStream(file).pipe(res);
      });
    },
  };
}
