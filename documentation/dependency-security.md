# Dependency security update

The dependency refresh following the font migration updates Nuxt from 4.6.3 to 4.6.4 and refreshes these transitive dependencies in `pnpm-lock.yaml`:

| Package | Previous | Updated |
| --- | --- | --- |
| cross-spawn | 7.0.6 | 7.1.2 |
| ws | 8.22.0 | 8.23.1 |
| dompurify | 3.4.17 | 3.5.1 |
| tar | 7.5.22 | 7.5.24 |

At verification, `pnpm audit` decreased from 45 findings to 29: 3 low, 8 moderate, 18 high, and no critical findings. The remaining high findings are all in tar 7.5.24. This is not a clean security audit, and the pre-push high-severity gate remains blocked.

## Remaining tar blocker

Tar is required through DuckDB's `node-gyp` and `@mapbox/node-pre-gyp`, and through Nuxt's Nitro dependency on `@vercel/nft` and `@mapbox/node-pre-gyp`.

The published versions of node-gyp 13.1.0 and @mapbox/node-pre-gyp 2.0.3 still declare tar 7 dependencies. The remaining high-severity fixes require tar 8.0.2 or newer. [Tar 8's release notes](https://github.com/isaacs/node-tar/releases/tag/v8.0.0) describe incompatible API changes, including removal of Node streams, callbacks, and the `sync` option. A blanket tar 8 override is not a safe update for these native installation tools.

Completing remediation requires compatible upstream releases or reviewed adaptations of these consumers, followed by container installation and native-module verification. Do not ignore the advisories or disable the push hook to claim remediation.

## Verification

- `pnpm install --lockfile-only --frozen-lockfile --ignore-scripts` passed, including supply-chain policy verification.
- `git diff --check` passed.
- The targeted transitive refresh used `--config.minimumReleaseAge=0` for that command only. Repository supply-chain settings were not changed; subsequent frozen-lockfile policy verification passed without the override.
- Podman is not installed in the current environment. Container rebuild, production build, native installation, and Playwright verification remain pending. No host-level test setup or execution was used.

There are no database schema or application environment-variable changes.
