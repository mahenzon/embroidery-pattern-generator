# PatternCraft

Turn an image into a cross-stitch pattern with DMC thread colors. Images are
processed in the browser. The app supports cropping, size and palette settings,
zoom, and PNG/PDF exports.

## Local development

Use Node.js 24 and npm. Install dependencies with `npm ci`.
If `.env.docker` does not exist, copy `.env.docker.example` to it. The example
configures the local DynamoDB container; keep real environment settings private.

Start the development containers with `docker compose up -d --build`, then open
<http://localhost:8080>. On the installed Podman/Compose setup, the compatible
startup command is:

```sh
COMPOSE_BAKE=false DOCKER_BUILDKIT=0 docker compose up -d --build
```

The app port is 8080. Existing DynamoDB and health-check infrastructure is used
for Docker development; GitHub Pages is a separate static build.

The dev image installs its own Linux dependencies; host `node_modules` stays
separate. After changing `package.json` or the lockfile, rebuild the image and
renew the app's dependency/build cache volumes:

```sh
COMPOSE_BAKE=false DOCKER_BUILDKIT=0 docker compose up -d --build --force-recreate --renew-anon-volumes app
```

This recreates the app and its caches while keeping the DynamoDB container.

Run checks on the host:

```sh
npm test
npm run check
npm run check:backlog
npm run build
```

## GitHub Pages

The workflow targets `master`; make it the GitHub repository's default branch.
`.github/workflows/pages.yml` checks pull
requests targeting `master`, and builds and deploys on pushes to `master` or a
manual run from that branch. Choose **GitHub Actions** in the repository's
**Settings → Pages → Build and deployment → Source** before the first deploy.

### First GitHub push

The prepared destination is `mahenzon/embroidery-pattern-generator`. Local
`origin` points to GitHub over SSH; the previous remote is retained as
`sourcecraft`. GitHub CLI authentication is not needed for these steps:

1. Create an empty GitHub repository named `embroidery-pattern-generator` under
   `mahenzon`, without a README, license, or `.gitignore`. For GitHub Free,
   choose public visibility.
2. Push the existing commits:

   ```sh
   git push -u origin master
   ```

3. In GitHub **Settings → General → Default branch**, select `master`.
4. In **Settings → Pages**, select **GitHub Actions** as the source.
5. Open **Actions → Checks and GitHub Pages → Run workflow** and choose `master`.
   Run this after enabling Pages if the initial push ran before configuration.

The project-site URL will be
<https://mahenzon.github.io/embroidery-pattern-generator/> once deployment
succeeds. The hosted repository and Pages settings are changed by the person
performing the push/setup; local preparation does not create or publish them.

The hosted workflow obtains the site path from GitHub's Pages configuration,
including custom domains. Pull-request checks infer the repository path. For a
local project-site build:

```sh
npm ci
npm run build:pages
npm run check:pages
```

The default path is `/embroidery-pattern-generator`. Override it for a renamed
repository, or use an empty path for an `owner.github.io` site or custom domain:

```sh
BASE_PATH=/another-repository npm run build:pages
BASE_PATH=/another-repository npm run check:pages
# Root-domain site:
BASE_PATH='' npm run build:pages
BASE_PATH='' npm run check:pages
```

Publish only `out/`. The build exports a disposable copy in `.pages-build/`,
omitting server API routes from that copy. Original health, Bridge, Toaster,
and DynamoDB source files stay intact. No credentials or database are needed on
Pages. `/upload/` supports direct loading; demo URLs and Next assets honor the
site path. `.nojekyll` preserves `_next/` assets.

`check:pages` verifies HTML references, route payloads, JavaScript chunks, demo
assets, and the absence of server/private files. `typecheck` generates Next's
declarations before checking a clean checkout.

Link prefetch is disabled to avoid a confirmed Next.js 16.2.2 static-export
fallback that requests server-only RSC URLs. Ordinary navigation, demo loading,
all editor steps, downloads, and reloads were verified against the exported
files. Re-enable prefetch after this upstream behavior is fixed and retested.

## Local GitHub Actions validation

Install `act` and use a Docker-compatible runtime. On Apple Silicon, an amd64
runner image can run through Colima with Rosetta. A separate profile leaves the
development containers in place:

```sh
colima start embroidery-act --cpu 4 --memory 4 --disk 30 --activate=false --ssh-config=false --vz-rosetta
```

Build the local runner fixture. It verifies the image's genuine Node 24.19.0
and npm 11.17.0 before marking the installation complete for `setup-node`.
The small build context excludes application files; the legacy builder avoids
requiring a separate BuildKit service:

```sh
DOCKER_HOST=unix://$HOME/.colima/embroidery-act/docker.sock DOCKER_BUILDKIT=0 \
  docker build --platform linux/amd64 --tag embroidery-act:node24 .github/act
```

Run all trigger fixtures (the manual fixture also checks a root-domain site):

```sh
for event in push pull_request workflow_dispatch; do
  DOCKER_HOST=unix://$HOME/.colima/embroidery-act/docker.sock act "$event" \
    --eventpath ".github/act/$event.json" --defaultbranch master \
    --container-architecture linux/amd64 --container-daemon-socket - \
    --platform ubuntu-latest=embroidery-act:node24 \
    --env-file /dev/null --secret-file /dev/null --var-file /dev/null \
    --input-file /dev/null --no-cache-server --concurrent-jobs 1 --pull=false \
    --env RUNNER_TOOL_CACHE=/opt/acttoolcache
done
```

These use synthetic repository metadata and do not contact a destination
repository. Local environment/secret files are not loaded.

Under `act`, the same dependency installation, tests, checks, export, and
artifact verification run. GitHub Pages configuration, artifact upload, and
publication require GitHub's APIs/OIDC and are explicitly skipped locally.
Deploy jobs announce this limitation rather than simulating a publication.

## Rendering limits

Large overview rasters are bounded to control memory. Preview/PNG symbols are
omitted below eight rendered pixels per stitch; PDF detail pages retain their
symbols. Maximum pattern height is 6000 stitches. Browser storage failures show
an error and attempt to restore the previous workflow.
