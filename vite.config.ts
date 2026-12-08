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
