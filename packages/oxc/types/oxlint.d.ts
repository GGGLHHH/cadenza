import type { ExternalPluginEntry, OxlintConfig } from 'oxlint'

/** Resolves an ESLint plugin from this package, for `jsPlugins`. */
export function plugin(name: string, specifier: string): ExternalPluginEntry

/** Tests and what only tests import, for an override of one's own. */
export const TEST_FILES: string[]

/** The rules every frontend shares. Pass it to `extends`. */
declare const config: OxlintConfig
export default config
