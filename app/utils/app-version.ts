import packageJson from '../../package.json';

/**
 * Application version from package.json. release-please updates this file;
 * do not hardcode a version elsewhere in the UI.
 */
export const APP_VERSION: string = packageJson.version;

/** Set to `1` only on CI release builds (`VITE_HAMBENCH_RELEASE`). */
export const IS_RELEASE_BUILD = import.meta.env.VITE_HAMBENCH_RELEASE === '1';

/** Short git commit at build time; empty when git is unavailable. */
export const APP_COMMIT: string = import.meta.env.VITE_APP_COMMIT ?? '';
