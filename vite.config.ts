import { defineConfig, type Plugin } from 'vite';
import vinext from 'vinext';
import { cloudflare } from '@cloudflare/vite-plugin';
import { responseStoreAdapter } from '@vinext/cloudflare/cache/response-store-adapter';
import { imagesOptimizer } from '@vinext/cloudflare/images/images-optimizer';
import { responseStoreServiceBinding } from './cloudflare.config';

/**
 * Cloudflare Workers cannot load native `.node` addons such as `sharp`.
 * Payload gracefully skips server-side resizing when `config.sharp` is undefined.
 */
function stubNativeSharp(): Plugin {
  const virtualId = '\0virtual:stub-sharp';
  return {
    name: 'stub-native-sharp',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'sharp' || id.startsWith('sharp/')) return virtualId;
      return undefined;
    },
    load(id) {
      if (id === virtualId) return 'export default undefined;\n';
      return undefined;
    },
  };
}

/**
 * Payload's REST router imports `ImageResponse` from `next/og.js` for `/api/og`,
 * pulling `@vercel/og` and 56 WASM binaries (~1.8 MB raw / ~921 KiB gzip) into the Worker.
 * Stub `next/og` and `@vercel/og` with a safe 501 Response class so `/api/og` never crashes.
 */
function stubNextOg(): Plugin {
  const virtualId = '\0virtual:stub-next-og';
  return {
    name: 'stub-next-og',
    enforce: 'pre',
    resolveId(id) {
      if (
        id === 'next/og' ||
        id === 'next/og.js' ||
        id === '@vercel/og' ||
        id.startsWith('@vercel/og/') ||
        id.replaceAll('\\', '/').endsWith('/vinext/dist/shims/og.js')
      ) {
        return virtualId;
      }
      return undefined;
    },
    load(id) {
      if (id !== virtualId) return undefined;
      return [
        'export class ImageResponse extends Response {',
        '  constructor(_element, _options) {',
        '    super(JSON.stringify({ error: "Open Graph image generation is disabled on Workers" }), {',
        '      status: 501,',
        '      headers: { "content-type": "application/json" },',
        '    });',
        '  }',
        '}',
        'export default { ImageResponse };',
        '',
      ].join('\n');
    },
  };
}

/**
 * Payload's `safeFetch` imports `Agent` and `fetch` from `undici`, bundling ~1.4 MB of Node HTTP
 * internals into the Worker. Alias `undici` to native `globalThis.fetch` (stripping `dispatcher`).
 */
function stubUndici(): Plugin {
  const virtualId = '\0virtual:stub-undici';
  return {
    name: 'stub-undici',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'undici' || id.startsWith('undici/')) return virtualId;
      return undefined;
    },
    load(id) {
      if (id !== virtualId) return undefined;
      return [
        'export class Agent {',
        '  constructor(_options) {}',
        '  close() { return Promise.resolve(); }',
        '  destroy() { return Promise.resolve(); }',
        '}',
        'export class Dispatcher {}',
        'export class Pool extends Agent {}',
        'export class Client extends Agent {}',
        'export function setGlobalDispatcher() {}',
        'export function getGlobalDispatcher() { return new Agent(); }',
        'export function fetch(input, init) {',
        '  if (init && typeof init === "object" && "dispatcher" in init) {',
        '    const { dispatcher: _dispatcher, ...rest } = init;',
        '    return globalThis.fetch(input, rest);',
        '  }',
        '  return globalThis.fetch(input, init);',
        '}',
        'export const Headers = globalThis.Headers;',
        'export const Request = globalThis.Request;',
        'export const Response = globalThis.Response;',
        'export const FormData = globalThis.FormData;',
        'export const WebSocket = globalThis.WebSocket;',
        'export default { Agent, Dispatcher, Pool, Client, setGlobalDispatcher, getGlobalDispatcher, fetch, Headers, Request, Response, FormData, WebSocket };',
        '',
      ].join('\n');
    },
  };
}

/**
 * Payload UI and translations import ~40 `date-fns/locale/*` modules.
 * Keep only `en-US` and `id` used by this project, and alias all others to `en-US`.
 */
function pruneDateFnsLocales(): Plugin {
  const prefix = 'date-fns/locale/';
  const virtualPrefix = '\0virtual:date-fns-locale:';
  const kept = new Set(['en-US', 'id']);

  return {
    name: 'prune-date-fns-locales',
    enforce: 'pre',
    resolveId(id) {
      if (!id.startsWith(prefix)) return undefined;
      const sub = id.slice(prefix.length).replace(/\.(?:m?js)$/, '');
      if (!sub || sub === 'index' || sub.includes('/') || kept.has(sub)) return undefined;
      return `${virtualPrefix}${sub}`;
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) return undefined;
      const sub = id.slice(virtualPrefix.length);
      const exportName = sub.replace(/-([a-zA-Z0-9])/g, (_, ch: string) => ch.toUpperCase());
      return [
        'import { enUS } from "date-fns/locale/en-US";',
        `export { enUS as ${exportName} };`,
        'export default enUS;',
        '',
      ].join('\n');
    },
  };
}

/**
 * Prevent `posthog-js` from being emitted into SSR/RSC Worker chunks; it only runs on the client.
 */
function stubPostHogServer(): Plugin {
  const virtualId = '\0virtual:stub-posthog-ssr';
  return {
    name: 'stub-posthog-ssr',
    enforce: 'pre',
    resolveId(id) {
      if (this.environment?.name === 'client') return undefined;
      if (id === 'posthog-js' || id.startsWith('posthog-js/')) return virtualId;
      return undefined;
    },
    load(id) {
      if (id !== virtualId) return undefined;
      return [
        'const noop = () => {};',
        'const stub = { init: noop, capture: noop, identify: noop, reset: noop };',
        'export const PostHogProvider = ({ children }) => children;',
        'export default stub;',
        '',
      ].join('\n');
    },
  };
}

/**
 * Migrations never run inside the Worker (`npm run deploy` applies them remotely first), so keep the
 * migration DDL and the Node-only remote-D1 client out of the RSC/SSR bundles.
 */
function stubWorkerMigrations(): Plugin {
  const migrationsId = '\0virtual:stub-worker-migrations';
  const remoteD1Id = '\0virtual:stub-worker-remote-d1';
  return {
    name: 'stub-worker-migrations',
    apply: 'build',
    enforce: 'pre',
    resolveId(id, importer) {
      const envName = this.environment?.name;
      if (envName !== 'rsc' && envName !== 'ssr') return undefined;
      if (!importer?.replaceAll('\\', '/').endsWith('/src/payload.config.ts')) return undefined;
      if (id === './migrations' || id === './migrations/index' || id === './migrations/index.ts') {
        return migrationsId;
      }
      if (id === './cms/remote-d1' || id === './cms/remote-d1.ts') return remoteD1Id;
      return undefined;
    },
    load(id) {
      if (id === migrationsId) return 'export const migrations = [];\n';
      if (id === remoteD1Id)
        return 'export async function createRemoteD1Binding() { return {}; }\n';
      return undefined;
    },
  };
}

/**
 * React 19 dev builds call `console.createTask(...)` whenever `console.createTask`
 * is truthy. In workerd (`nodejs_compat`), `node:console` exposes `createTask` as a
 * stub that throws `The Console.createTask method is not implemented`, aborting
 * React initialization in `vite dev`. Also ensure `rsc` optimizeDeps includes the
 * `react-server` condition (overridden by `@cloudflare/vite-plugin` defaults) so
 * packages like `next-intl/server` resolve their RSC entrypoints in `vite dev`.
 */
function workerdDevCompat(): Plugin {
  const stripCreateTask = (code: string, id: string): string | null => {
    if (!/[/\\]node_modules[/\\]react(?:-dom|-server-dom-webpack)?[/\\]/.test(id)) return null;
    if (!code.includes('console.createTask')) return null;
    return code.replaceAll('console.createTask', 'undefined');
  };

  const rscClientBoundaryPackages = [
    'next-intl',
    'payload',
    '@payloadcms/next',
    '@payloadcms/ui',
    '@payloadcms/richtext-lexical',
    '@payloadcms/plugin-seo',
    '@payloadcms/translations',
  ];

  return {
    name: 'workerd-dev-compat',
    apply: 'serve',
    configEnvironment(name) {
      if (name !== 'rsc' && name !== 'ssr') return undefined;
      return {
        optimizeDeps: {
          ...(name === 'rsc' ? { exclude: rscClientBoundaryPackages } : {}),
          rolldownOptions: {
            plugins: [
              {
                name: 'patch-react-console-create-task',
                transform(code, id) {
                  const patched = stripCreateTask(code, id);
                  return patched ? { code: patched } : null;
                },
              },
            ],
          },
        },
      };
    },
    configResolved(resolvedConfig) {
      const rscEnv = resolvedConfig.environments['rsc'];
      if (!rscEnv) return;
      const rolldownOpts = rscEnv.optimizeDeps.rolldownOptions as
        { resolve?: { conditionNames?: string[] } } | undefined;
      if (rolldownOpts?.resolve?.conditionNames) {
        rolldownOpts.resolve.conditionNames = [
          'react-server',
          ...rolldownOpts.resolve.conditionNames.filter((c) => c !== 'react-server'),
        ];
      }
    },
    transform(code, id) {
      // Break next-intl/server ESM circular TDZ when excluded from optimizeDeps in RSC dev:
      // `getMessages` -> `getConfig` -> `next-intl/config` -> `getRequestConfig` runs before
      // `getRequestConfig` is awaited unless `getRequestConfig` is imported first.
      if (id.includes('next-intl') && id.includes('server.react-server.js')) {
        const lines = code.split('\n');
        const idx = lines.findIndex((l) => l.includes('getRequestConfig'));
        if (idx > 0) {
          const [line] = lines.splice(idx, 1);
          if (line) return [line, ...lines].join('\n');
        }
      }
      return stripCreateTask(code, id);
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      // Payload imports `fileTypeFromFile` from `file-type`, whose `default` export
      // resolves to `core.js` (missing `fileTypeFromFile`) during Vite dep optimization.
      'file-type': 'file-type/node',
    },
  },
  plugins: [
    stubNativeSharp(),
    stubNextOg(),
    stubUndici(),
    stubWorkerMigrations(),
    pruneDateFnsLocales(),
    stubPostHogServer(),
    vinext({
      cache: responseStoreAdapter(),
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      auxiliaryWorkers: [{ config: responseStoreServiceBinding }],
      viteEnvironment: {
        name: 'rsc',
        childEnvironments: ['ssr'],
      },
    }),
    workerdDevCompat(),
  ],
});
