import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { moduleIconCollectionNames } from './app/utils/module-icons';

const rootDirectory = fileURLToPath(new URL('.', import.meta.url));

function readGitCommitShort(): string {
  try {
    return execSync('git rev-parse --short HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

const appCommitShort = readGitCommitShort();

function stub(relativePath: string): string {
  return resolve(rootDirectory, relativePath);
}

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@nuxt/ui'],

  // Shell files use unprefixed names in templates; scan the rest of ~/components as usual.
  components: [
    {
      path: '~/components/shell',
      pathPrefix: false,
    },
    {
      path: '~/components',
      ignore: ['shell/**'],
    },
  ],

  css: ['~/assets/css/main.css', '~/assets/css/v4-shell.css', '~/assets/css/v4-map.css', '~/assets/css/v4-radio-tabs.css'],

  ssr: false,

  ui: {
    fonts: false,
    theme: {
      colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'teal', 'violet'],
    },
  },

  colorMode: {
    preference: 'system',
    fallback: 'light',
    storageKey: 'ham-radio-color-mode',
  },

  telemetry: false,

  // Tauri serves the generated SPA with no Nuxt server and may be offline.
  // Bundle every statically known icon and never call api.iconify.design.
  // Module JSON is not part of the source scan, so clientBundle.icons also
  // includes the curated Lucide set from app/utils/module-icons.ts.
  icon: {
    provider: 'none',
    fallbackToApi: false,
    customCollections: [
      {
        prefix: 'hambench',
        dir: './app/assets/icons',
      },
    ],
    clientBundle: {
      icons: moduleIconCollectionNames(),
      scan: {
        // The default scan skips .ts, which is where toast and tab icons live.
        globInclude: ['**/*.{vue,jsx,tsx,md,mdc,mdx,yml,yaml,js,ts}'],
        globExclude: ['node_modules', 'dist', 'build', '.output', 'coverage', 'test', 'tests', 'src-tauri', '.*'],
      },
      includeCustomCollections: true,
    },
  },

  devServer: {
    host: '0.0.0.0',
  },

  vite: {
    clearScreen: false,
    envPrefix: ['VITE_', 'TAURI_'],
    define: {
      global: 'globalThis',
      'process.argv': JSON.stringify(['nuxt', 'ham-radio-ui']),
      'import.meta.env.VITE_APP_COMMIT': JSON.stringify(appCommitShort),
    },
    optimizeDeps: {
      exclude: ['@springfield/ham-radio-driver', 'maplibre-gl'],
      include: [
        '@tauri-apps/api/core',
        '@tauri-apps/plugin-dialog',
        '@tauri-apps/plugin-sql',
        '@springfield/ham-radio-driver > semver/functions/satisfies.js',
        '@springfield/ham-radio-driver > semver/functions/valid.js',
      ],
    },
    json: {
      stringify: true,
      namedExports: false,
    },
    plugins: [
      {
        name: 'webview-node-shims',
        enforce: 'pre',
        resolveId(id: string) {
          if (id.includes('log-comparator')) {
            return stub('./app/utils/log-comparator-stub.ts');
          }

          if (id.includes('radio-protocol-schema')) {
            return stub('./app/utils/json-default-stub.ts');
          }

          if (id.includes('bands.json')) {
            return stub('./node_modules/@springfield/ham-radio-utils/dist/db/bands.json');
          }

          if (id.includes('license-classes.json')) {
            return stub('./node_modules/@springfield/ham-radio-utils/dist/db/license-classes.json');
          }

          return undefined;
        },
        transformIndexHtml() {
          return [
            {
              tag: 'script',
              children: 'globalThis.process = globalThis.process || {}; globalThis.process.argv = globalThis.process.argv || ["nuxt", "ham-radio-ui"];',
              injectTo: 'head-prepend',
            },
          ];
        },
      },
    ],
    resolve: {
      alias: {
        eventemitter3: stub('./app/utils/event-emitter.ts'),
        '@springfield/ham-radio-utils': stub('./app/utils/ham-radio-utils-shim.ts'),
        serialport: stub('./app/utils/serialport-stub.ts'),
        '@serialport/parser-byte-length': stub('./app/utils/byte-length-parser.ts'),
        path: stub('./app/utils/path-stub.ts'),
        os: stub('./app/utils/os-stub.ts'),
        fs: stub('./app/utils/fs-stub.ts'),
        'fs/promises': stub('./app/utils/fs-promises-stub.ts'),
        'node:path': stub('./app/utils/path-stub.ts'),
        'node:os': stub('./app/utils/os-stub.ts'),
        'node:fs': stub('./app/utils/fs-stub.ts'),
        'node:fs/promises': stub('./app/utils/fs-promises-stub.ts'),
      },
    },
    server: {
      strictPort: true,
      proxy: {
        '/api/noaa': {
          target: 'https://services.swpc.noaa.gov',
          changeOrigin: true,
          rewrite: (path: string) => path.replace(/^\/api\/noaa/, ''),
        },
      },
    },
  },


  ignore: ['**/src-tauri/**'],
});
