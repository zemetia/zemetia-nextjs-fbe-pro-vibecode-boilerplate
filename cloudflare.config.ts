import { bindings, defineConfig, defineWorker } from 'cf/config';
import { createWorkersResponseStoreServiceBindingConfig } from '@vinext/cloudflare/cache/config';

const responseStore = await createWorkersResponseStoreServiceBindingConfig({
  worker: {
    name: 'template-app-response-store',
    compatibilityDate: '2026-12-03',
  },
  bucket: 'template-app-response-store-cache-bodies',
});

export const responseStoreServiceBinding = responseStore.serviceBindingWorker;

export default defineConfig({
  worker: defineWorker({
    ...responseStore.applicationWorker,
    name: 'template-app',
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-12-03',
    compatibilityFlags: ['nodejs_compat'],
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
    },
    env: {
      ...responseStore.applicationWorker.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      D1: bindings.d1({
        name: 'app-db',
      }),
      R2: bindings.r2({
        name: 'app-media',
      }),
    },
  }),
});
