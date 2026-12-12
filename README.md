# Brighter Worlds Online Tools

Some tools to assist with playing / running a game of [Brighter Worlds RPG](https://brighterworldsrpg.com) (by David Lombardo).

Created using SvelteKit and Tailwind CSS.

See the [documentation index](docs/README.md) for sheet formats, storage, backups, migration and account APIs.

`pnpm check` validates Svelte and TypeScript. `pnpm test:unit --run` runs the unit suite. `pnpm build` prepares the Cloudflare Worker application without deploying it; `pnpm check:worker` checks the resulting artifact. `pnpm build:pages` prepares a Pages compatibility build.

## Beyond20

In Beyond20, add the Brighter Worlds site to custom domains, grant access, reload the sheet and select your VTT. Open **Sheet Settings → Share through Beyond20** and confirm with **OK**. The switch starts off and applies to standalone character and companion sheets in this browser. Embedded sheets and GM tools do not forward messages.

Rolls go out automatically with their original dice and highest result. Use the share button on equipment, spells or rituals to send a description. Browser-tab and Discord sharing have independent switches. Detection means the extension is available locally. Beyond20 does not confirm delivery, and missed messages are never replayed.

## Installing Sheet Bridge

Use pnpm 12.29.0 with the checked-in lockfile and workspace build approvals. The scoped registry in `.npmrc` serves `@ttrpg-tools/sheet-bridge` 0.6.1. For local installs, configure npm.bate.dev authentication in your user npm configuration or use the CI variables below. Keep tokens out of project files tracked by Git.

For Cloudflare Workers Builds, set the build secret `FIRESTASH_TOKEN` to a registry read token and set `NPM_CONFIG_USERCONFIG=.npmrc.ci` before dependency installation. The CI file contains only the variable reference. [Workers Builds uses the project packageManager pin](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/#package-manager-versions). Keep any `PNPM_VERSION` override aligned with it. Run `CI=true pnpm install --frozen-lockfile` followed by `pnpm build:ci` to validate.
