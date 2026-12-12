# PatternCraft

Turn images into cross-stitch patterns with DMC thread colors. Crop your image,
adjust the size and palette, then export printable PNG or PDF charts.
Images are processed in your browser.

The [demo gallery](http://localhost:8080/upload?tab=demo) has four miniatures
at 40 × 30 stitches and six designs at 72 × 54. Each card lists the thread
count for the full design. You can change the crop, size or palette in the
editor. The designs use flat DMC colors and leave the fabric visible around
the motif.

JPEG, PNG and WebP files up to 20 MB are supported. HEIC requires a browser
that can decode it. Originals over 2 MB stay in memory until you leave or
reload the page. A crop keeps the original pixels and transparent areas stay
unstitched. The size slider uses larger steps at high widths. Type an exact
width from 10 to 1500 stitches if needed.

Enable symbols in the preview to see the stitch grid. Large PNGs omit
symbols when cells would be too small to read. For printing, choose PDF.
Charts with more than 50 detail sections can be downloaded in numbered parts,
each with its own overview and full legend. Adjacent sections overlap by
10 stitches. Count the shaded strip only once.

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

Run `npm test` and `npm run check` on the host. With the app running, the
browser tests check mobile layout, upload rejection, cropping, sizing,
palette changes, zoom, reload and downloads. The gallery test opens every
design, verifies its preview and checks thread counts and bare fabric at
the suggested size and at widths of 40 and 100 stitches.

```sh
npx --yes @playwright/cli -s=pattern-smoke open http://localhost:8080
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-pattern.js
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-demos.js
npx --yes @playwright/cli -s=pattern-smoke close
```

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
