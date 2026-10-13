# GitHub Pages preparation

The local branch is `master`. Previous fixes were committed by concern, followed
by static export, Actions, and navigation changes. The SourceCraft `origin` is
preserved. GitHub destination and authentication are required to change a
remote repository's default branch.

## Implemented and checked

- `build:pages` exports a temporary source copy without server routes; original
  health and DynamoDB source remain intact. Both project and root-domain paths
  build successfully. `check:pages` verifies the output rather than accepting
  the build process alone.
- Demo image display/fetch honors the site prefix. Directory routes, route
  payloads, client chunks, and `.nojekyll` are included in `out/`.
- One workflow covers master pushes, pull requests, and manual runs. Local
  `act` fixtures cover both project-site and root-domain path selection.
- Lazarus review found a dependency on ignored `next-env.d.ts`; the build now
  generates it in staging, and type checks generate their own route types.
- Browser smoke found Next 16.2.2's Full-prefetch fallback requesting server
  RSC URLs. Disabling Link prefetch fixed navigation without rewriting RSC
  responses. Home, demos, all editor steps, PNG download, header navigation,
  and reload passed against actual exported files via static-file interception
  at `http://localhost:8080`.

Normal build, lint/type checks, 15 regressions, backlog checks, actionlint, and
changed-file formatting pass. Independent reviewers rechecked the fixes and
returned no remaining findings.

## Dependency fixes

The final CI install exposed 34 npm audit findings, including two critical
package aggregates. Next.js and its matching ESLint configuration were updated
from 16.2.2 to 16.3.8, the smallest release covering the reported direct Next
advisories. Compatible dependency updates were applied without `--force` or
overrides. Sharp, PostCSS, proxy-addr, the MCP SDK, and DOMPurify now resolve to
patched versions. Tests and lint/type checks pass with the updated lockfile;
Lazarus's independent manifest/lock review returned no findings.

The final audit has nine high findings and zero critical, moderate, or low
findings. All remaining entries descend from the unpatched `braces <=3.0.3`
glob-tooling advisory in ESLint and shadcn. npm's suggested breaking downgrades
were not applied. This tooling limitation remains; these packages do not handle
the app's uploaded images or serve the exported Pages site.

## act and remote status

The Linux amd64 runner runs in a separate Colima profile. Runner downloads and
Git cloning were slow; official action tag archives were supplied through
`--local-repository` to execute the same action code locally.

An initial reused container lacked the Node cache completion marker. The stale
CI container was removed, and the rebuilt runner's installed Node/npm versions
and marker were verified. The first full run then exposed `act` deriving
`github.repository` from the SourceCraft origin. The workflow now prefers the
event's repository metadata, with `github.repository` as fallback; the origin
was preserved.

All three events passed with `act 0.2.89` and the verified Node 24 runner:

| Event               | Site path                       | Result                                                       |
| ------------------- | ------------------------------- | ------------------------------------------------------------ |
| `push`              | `/embroidery-pattern-generator` | Build/checks/artifact passed; local deploy limitation passed |
| `pull_request`      | `/embroidery-pattern-generator` | Build/checks/artifact passed; deploy excluded                |
| `workflow_dispatch` | empty, root-domain site         | Build/checks/artifact passed; local deploy limitation passed |

Each run performed `npm ci`, all 15 tests, lint/type checks, backlog validation,
static export, and artifact assertions. Official actions were supplied from their
tag archives because the remote action download path stalled. Sequential runs
reused only the verified new CI container. GitHub Pages configuration, upload,
and publication steps are explicitly skipped under act; hosted publication/OIDC
must be verified on GitHub. Final host production and Pages builds also passed.
The exported editor/demo/PNG/reload browser smoke passed again after the upgrade,
with no missing files or browser errors.

The local Docker environment file remains on disk, is ignored, and has a tracked
example. Environment contents and historical commits were not audited for
credentials. No site was published during preparation.

## Local dev recovery

The running Next.js dev process loaded the previous version before the host
dependency update. Because development bind-mounts host `node_modules`, it now
reports missing old Next internal modules and returns HTTP 500. The production
build and exported artifact pass independently. Compose still reports the app
as `Up`; AGENTS.md permits recreation only when it explicitly reports
`unhealthy`. An exception for one `docker compose up -d --force-recreate app`
was requested; no container was restarted without that exception.

## Primary sources

- [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports)
- [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
- [act runner options](https://nektosact.com/usage/runners.html)
- [Next.js patched release advisory](https://github.com/advisories/GHSA-4jqv-mc3x-m676)
- [Remaining glob-tooling advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
