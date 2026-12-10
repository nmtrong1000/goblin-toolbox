/*
 * Packages that import the shared @codemirror/* singletons must not be pre-bundled by the dev
 * server: the pre-bundle runs before the singletons are ready ("completeFromList is not a function").
 */
import { federation } from '@module-federation/vite';
import { codeMirrorSingletons, federationName, sharedSingletons } from '@goblin/ui-kit/federation';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const slug = 'mock-data';

export default defineConfig({
  base: `/remotes/${slug}/`,
  plugins: [
    react(),
    federation({
      name: federationName(slug),
      filename: 'remoteEntry.js',
      exposes: { './Tool': './src/Tool.tsx' },
      shared: { ...sharedSingletons, ...codeMirrorSingletons },
      dts: false,
    }),
  ],
  optimizeDeps: {
    exclude: ['@codemirror/lang-json', '@codemirror/lang-sql', '@codemirror/lang-xml'],
  },
  build: { target: 'esnext', outDir: `dist/remotes/${slug}`, emptyOutDir: true },
});
