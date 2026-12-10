/*
 * Module Federation shared singletons for the Host and every tool remote. Both sides must pass this
 * same object, or a remote loads its own copy of React or i18next and hooks break at runtime.
 * requiredVersion repeats the pnpm catalog in pnpm-workspace.yaml; change both together.
 *
 * codeMirrorSingletons is only for remotes that use CodeMirror (ADR 0004). Such a remote must list
 * every package below as a direct dependency, or it silently bundles a second copy.
 */
export const sharedSingletons = {
  react: { singleton: true, requiredVersion: '^19.1.0' },
  'react-dom': { singleton: true, requiredVersion: '^19.1.0' },
  'react-router-dom': { singleton: true, requiredVersion: '^7.6.2' },
  i18next: { singleton: true, requiredVersion: '^25.2.1' },
  'react-i18next': { singleton: true, requiredVersion: '^15.5.2' },
};

export const codeMirrorSingletons = {
  '@codemirror/state': { singleton: true, requiredVersion: '^6.7.6' },
  '@codemirror/view': { singleton: true, requiredVersion: '^6.43.15' },
  '@codemirror/language': { singleton: true, requiredVersion: '^6.13.1' },
  '@codemirror/commands': { singleton: true, requiredVersion: '^6.11.1' },
  '@codemirror/search': { singleton: true, requiredVersion: '^6.7.2' },
  '@codemirror/autocomplete': { singleton: true, requiredVersion: '^6.20.4' },
  '@codemirror/lint': { singleton: true, requiredVersion: '^6.9.8' },
  '@lezer/common': { singleton: true, requiredVersion: '^1.5.6' },
  '@lezer/highlight': { singleton: true, requiredVersion: '^1.2.5' },
  '@lezer/lr': { singleton: true, requiredVersion: '^1.4.12' },
};

export function federationName(slug: string) {
  return slug.replaceAll('-', '_');
}
