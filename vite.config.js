import { pbkdf2Sync, randomBytes } from "node:crypto";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { accountApiProxy } from "./scripts/account-api-proxy.mjs";
import { localBongo } from "./scripts/local-bongo.mjs";
import { previewCacheHeaders } from "./scripts/preview-cache-headers.mjs";
import settings from "./config/settings.cjs";

const ADMIN_KEY_ITERATIONS = 600_000;

/*
 * Lets the admin code work in the browser when the account API is offline
 * (src/lib/localAdmin.js). Only a salted PBKDF2 hash of ADMIN_KEY is
 * embedded, never the key itself; the format is "salt:iterations:hash".
 */
function adminKeyVerifier(adminKey) {
  if (!adminKey || adminKey.length < 16) return "";

  const salt = randomBytes(16);
  const hash = pbkdf2Sync(adminKey, salt, ADMIN_KEY_ITERATIONS, 32, "sha256");

  return `${salt.toString("base64")}:${ADMIN_KEY_ITERATIONS}:${hash.toString("base64")}`;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Public settings (config/settings.cjs, `public: true`) for src/lib/siteConfig.js.
  const siteConfig = settings.publicConfig(env);
  const accountApiOrigin = siteConfig.ACCOUNT_API_ORIGIN.replace(/\/+$/, "");

  return {
    plugins: [
      react(),
      // Long caching for hashed assets, never cache a missing one (preview).
      previewCacheHeaders(),
      // The Bongo Cat assets imported here win over the live API's (dev).
      localBongo(),
      // /account-api on the site's own origin (dev + preview), so admin-key
      // logins and FDC uploads also work on localhost or a LAN server.
      accountApiProxy({
        targets: (
          env.ACCOUNT_API_PROXY_TARGETS ||
          [`http://127.0.0.1:${env.ACCOUNT_API_PORT || 3002}`, accountApiOrigin].filter(Boolean).join(",")
        )
          .split(",")
          .map((target) => target.trim())
          .filter(Boolean),
        frontendOrigin: env.FRONTEND_ORIGIN || "http://localhost:5173",
      }),
    ],
    base: "/",
    build: {
      outDir: "dist",
      emptyOutDir: true,
      /*
       * three.js (the /card setup viewer) and xterm (the hub console) get
       * their own chunks: both load only when needed, and they stay cached
       * when our own code around them changes. three.js on its own is about
       * 540 kB minified (WebGL renderer + shaders, already tree-shaken) and
       * can't be split usefully, so the warning limit sits just above it.
       */
      chunkSizeWarningLimit: 560,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "three", test: /node_modules[\\/](?:\.pnpm[\\/])?three[@\\/]/ },
              { name: "xterm", test: /node_modules[\\/](?:\.pnpm[\\/])?@xterm[+\\/]/ },
              // Every language except English (bundled, lib/i18n.js) in one file per language.
              { debugName: "locales", name: (id) => `locale-${/locales[\\/]([^\\/]+)[\\/]/.exec(id)?.[1] ?? "x"}`, test: /src[\\/]locales[\\/](?!en[\\/])/ },
            ],
          },
        },
      },
    },
    define: {
      "import.meta.env.SITE_CONFIG": JSON.stringify(siteConfig),
      "import.meta.env.VITE_ADMIN_KEY_VERIFIER": JSON.stringify(
        adminKeyVerifier(env.ADMIN_KEY),
      ),
    },
    server: {
      host: true,
      proxy: {
        "/api": {
          target: `http://127.0.0.1:${env.PORT || 3001}`,
          changeOrigin: true,
        },
        // The profile API without a prefix (its /<id>-ui pages, used by /hub in dev).
        "/profile-api": {
          target: `http://127.0.0.1:${env.PORT || 3001}`,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/profile-api/, "") || "/",
        },
      },
    },
    preview: {
      port: 8081,
      strictPort: true,
      allowedHosts: ["home.master3307.org"],
    },
  };
});
