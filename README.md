# PatternCraft

Turn images into cross-stitch patterns with DMC thread colors. Crop your image,
adjust the size and palette, then export printable PNG or PDF charts.
Images are processed in your browser.

## Run locally

Requires **Node.js 24** and **Docker Compose**.

```sh
npm ci
cp -n .env.docker.example .env.docker
docker compose up -d --build
```

Open **<http://localhost:8080>**. Try a demo image or upload your own.

After changing dependencies, refresh the app's Linux dependency cache:

```sh
docker compose up -d --build --force-recreate --renew-anon-volumes app
```

## Checks

Run `npm test` and `npm run check` on the host.

## GitHub Pages

Select **Settings → Pages → Source → GitHub Actions**. The included workflow
checks changes and deploys pushes to `master`. You can also run it manually
from the **Actions** tab.

For a local static export, run `npm run build:pages` followed by
`npm run check:pages`. Output is in `out/`. No database is needed for Pages.

## Thread colors

The 489 six-strand floss colors are adapted from [craft-color-codes 1.1.0](https://www.npmjs.com/package/craft-color-codes/v/1.1.0)
by [MakeBead](https://makebead.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The DMC floss data was reformatted for TypeScript. Screen colors are estimates.
Compare samples with real thread before buying.
