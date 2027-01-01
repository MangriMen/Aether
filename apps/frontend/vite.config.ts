import type { UserConfig } from 'vite';
import type { InlineConfig } from 'vitest/node';

import path from 'path';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';
import vitePluginChecker from 'vite-plugin-checker';
import { defineConfig } from 'vitest/config';

const host = process.env.TAURI_DEV_HOST;

const vitePluginCheckerConfig = vitePluginChecker({
  typescript: true,
  // tsc already runs in lint:types; a second run inside vite build costs most of the build time
  enableBuild: false,
  overlay: {
    initialIsOpen: false,
  },
});

const solidPluginConfig = solid();

const iconsConfig = Icons({
  compiler: 'solid',
  autoInstall: false,
});

const plugins = [
  vitePluginCheckerConfig,
  solidPluginConfig,
  tailwindcss(),
  iconsConfig,
];

const srcAliases = {
  '@/app': path.resolve(import.meta.dirname, './src/app'),
  '@/features': path.resolve(import.meta.dirname, './src/features'),
  '@/platform': path.resolve(import.meta.dirname, './src/platform'),
  '@/shared': path.resolve(import.meta.dirname, './src/shared'),
  '@/test': path.resolve(import.meta.dirname, './src/test'),
};

const testConfig = {
  environment: 'jsdom',
  // create jsdom once per worker instead of once per test file; files stay isolated
  pool: 'vmThreads',
  setupFiles: ['./src/test/setup.ts'],
  alias: srcAliases,
  // Loaded by Node they get their own copy of Solid, and their signals update nothing.
  server: { deps: { inline: [/@solid-primitives/] } },
} satisfies InlineConfig;

const developmentConfig: UserConfig = {
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
  },
};

const buildConfig: UserConfig['build'] = {
  chunkSizeWarningLimit: 1500,
  // the app's CSP allows no `data:` URLs, so a small font inlined into the CSS would not load
  assetsInlineLimit: 0,
};

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  resolve: { tsconfigPaths: true },

  plugins,

  test: testConfig,
  build: buildConfig,

  ...developmentConfig,
}));
