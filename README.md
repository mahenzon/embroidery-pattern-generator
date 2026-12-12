# PatternCraft

Turn images into cross-stitch patterns with DMC thread colors. Crop your image,
adjust the size and palette, then download PNG, PDF, SAGA or Paradise files.
Images are processed in your browser.

The [demo gallery](http://localhost:8080/upload?tab=demo) has four miniatures
at 40 × 30 stitches and six designs at 72 × 54. Each card lists the thread
count for the full design. You can change the crop, size or palette in the
editor. The designs use flat DMC colors and leave the fabric visible around
the motif.

For flat illustrations and pixel art, each stitch uses the solid color
covering the most area inside that cell. Blended outlines are resolved from
nearby colors. Cells with less than half opacity-weighted coverage stay bare.
Photos and gradients use smooth resizing from the original crop. The default
cleanup keeps connected details of two stitches or more in demos and four or
more in uploads. You can change this in the advanced palette settings.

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

## Stitching apps

On the preview screen, choose **SAGA** for Cross Stitch Saga (`.saga`) or
**Paradise** for Cross Stitch Paradise (`.dize`). Open the downloaded file
in the matching app. On mobile, DIZE support may require
[Paradise PRO](https://cs-paradise.com/ru/pro-features).

Both files contain the entire chart, regardless of the PDF section selected.
They use the final DMC palette, two strands per full cross, the selected
fabric color and count, and the image name as the chart title. Bare fabric
stays unstitched. The apps use a separate set of printable symbols so each
thread stays distinguishable in readers with one-byte symbol codes.

The TypeScript writers run in the browser, with a web worker for large grids.
SAGA requires Web Crypto on HTTPS or localhost. Its archive includes Noto Sans
and its SIL Open Font License. Neither format requires an upload, Java,
WebAssembly or a converter service. The files are account-independent.

## Run locally

Requires **Node.js 24** and **Docker Compose**.

```sh
npm ci
cp -n .env.docker.example .env.docker
docker compose up -d --build
```

Open **<http://localhost:8080>**. Try a demo image or upload your own.

Display the health column explicitly, since Podman can show only container
uptime in the default Compose table.

```sh
docker compose ps --format '{{.Service}} {{.Status}} {{.Health}}'
```

The development health check requests `/api/health` on port 8080 every
20 seconds. After a one-minute startup grace period, three consecutive
failures mark the app unhealthy. If that happens, recreate just the app
and leave DynamoDB running.

```sh
docker compose up -d --force-recreate --no-deps app
```

After changing dependencies, refresh the app's Linux dependency cache:

```sh
docker compose up -d --build --force-recreate --renew-anon-volumes app
```

## Checks

Run `npm test` and `npm run check` on the host. With the app running, the
browser tests check mobile layout, upload rejection, cropping, sizing,
palette changes, zoom, reload and all four download signatures. The gallery
test checks the size preview and the DMC chart of every design at widths of
40, 56, 72, 100 and 137 stitches. It compares each colored stitch with the
source pixels under it and checks thread counts, isolated stitches and bare
fabric. It also checks the robot's eyes in a square crop and a PNG upload.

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
