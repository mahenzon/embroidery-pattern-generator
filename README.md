# PatternCraft

Turn images into cross-stitch patterns with DMC thread colors. Crop your image,
adjust the size and palette, then download PNG, PDF, SAGA or Paradise files.
Images are processed in your browser.

[Open PatternCraft](https://mahenzon.github.io/embroidery-pattern-generator/)

## Language

PatternCraft opens in English unless your browser lists Russian as a preferred
language. Choose **EN** or **RU** in the header to switch
languages without losing your edits. The choice stays in the URL as
`?lang=en` or `?lang=ru` across navigation and reloads. Open the plain site
address to use browser detection again.

The editor, notifications and PDF use the selected language. SAGA and
Paradise files also use it for fabric colors, credits and example titles.
The Russian interface and PDF show translated shade descriptions. Hover
over a shade in the palette or thread list to see its English catalog
name. DMC numbers and the original shade names in SAGA and Paradise files
stay the same in both languages. The installed app and its shortcuts open
in the language used for installation.

## Install and use offline

Open the published HTTPS site in a regular browser window on **each device**.
Choose **Install** and wait for **Ready to use offline**. The first
download is about 3.7 MiB including the gallery, DMC swatches, workers and
export fonts. No account or running computer is needed after that.

- **Android, Chrome and Edge** — choose **Install app** in the
  app or use the browser's install menu.
- **iPhone and iPad** — in Safari, use **Share → Add to Home Screen**.
  Open the new icon once while online and check the offline status there.
  The installed app may have storage separate from the Safari tab.
- **Desktop** — install from the address bar or browser menu if supported.
  The same site can also work offline in a regular tab.

Try airplane mode, reopen the app, select a photo or demo and download a
chart. PNG, PDF, SAGA and Paradise work offline. The offline cache contains
app files only. Download your chart before closing the editor. Clearing site
data or browser storage eviction requires another online visit. The app
checks for missing files when it opens. If it finds a gap while offline,
reconnect and select **Retry download**. To apply an update, close all
PatternCraft windows and reopen the app.

## Portable build

Run `npm ci` with Node.js 24 and then `npm run build:offline` to produce
`build/PatternCraft.zip`. Unzip it at the root of an HTTPS static site,
including the `_next` directory. Serve JavaScript with a JavaScript MIME type
and revalidate `sw.js` on each visit. For a subdirectory, use the GitHub
Pages build below with the appropriate `BASE_PATH`.

To run a copy on a different computer with Python 3, open a terminal in the
unzipped folder and run the following command.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

On Windows use `py -3` in place of `python3`. Open
[localhost:8080](http://localhost:8080) on that computer. Browsers allow
service workers on localhost. A phone needs the HTTPS site because its
localhost points to the phone itself. Opening the HTML file directly or
using an unsecured LAN address cannot install a service worker.

## Create a pattern

On the home page, drag the divider to compare the photo with the stitched
sample. Select **Photo** or **Stitched** to see either side in full. Select
the same option again to bring back the split view.

Choose **Upload a photo** or drop a file on the comparison to try your own
image. Select a hoop to adjust that design. **Adjust your pattern** lets
you change the width and DMC color limit while viewing the full image,
stitched result or symbol chart. Measurements use 14 ct Aida. Open
**Chart & DMC threads** for zoom, stitch inspection and the thread list.
**Edit and download** brings the original, size and palette into the editor.
Trying a design leaves your previous work intact until you take that step.

The ginger cat portrait is AI-generated. The chart and stitch previews use
the same sampling and DMC matching code as the editor.

The [demo gallery](https://mahenzon.github.io/embroidery-pattern-generator/upload/?tab=demo) has four miniatures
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

On **Upload**, choose a file, drop it on the picker or paste an image with
Ctrl+V or Command+V. The app only handles images you paste on this screen.
JPEG, PNG and WebP files up to 20 MB are supported. HEIC requires a browser
that can decode it. Originals over 2 MB stay in memory until you leave or
reload the page. If a browser cannot copy a smaller image into the tab
session, the editor can use the same in-memory path. Download the chart
before reloading. For images the tab can restore, **Resume editing** on the
home page opens the last usable crop, size or palette in that tab.

A crop keeps the original pixels and transparent areas stay
unstitched. The size slider uses larger steps at high widths. Type an exact
width from 10 to 1500 stitches and press Enter to continue after the preview
updates. Press Escape while it redraws to stay on this step. Tall crops can
have a smaller maximum. Select any completed step to revisit it.

On the palette step, use **Before thread matching** to compare the sampled crop
with the DMC chart. Select a color under **DMC colors** to jump to its
frequency slider in **Advanced settings**. Adjust the share of that thread
or use **−** to exclude it and **+** to restore it. If the last
thread disappears, **Restore all threads** restores the palette without
changing the crop, size, or color limit.

Use **Undo change** and **Redo change** to compare earlier palette choices.
A slider drag counts as one change. The editor keeps up to six recent
chart results in memory within a 12 MiB pixel buffer budget. Older and
larger charts are recalculated when you revisit them.

Click or tap a cell in the preview to see its row, column and DMC code.
With the chart focused, press Enter to select the center, use the arrows
to move and press Escape to clear the selection. Use **+** and **−** to
zoom, **0** to fit the chart, and drag to pan. Ctrl or Command with the
mouse wheel zooms around the pointer or the selected stitch.

Choose a thread in **DMC threads** to highlight just its stitches. The
other colors fade so you can still see the outline of the design. Select
**Show all** to return to the full chart at the same zoom. Downloads always
contain all thread colors.

Enable symbols in the preview to see the stitch grid. Large PNGs omit
symbols when cells would be too small to read. For printing, choose PDF.
The PDF writer runs in a worker when available. It embeds one indexed pixel
per stitch in the overview and works even when the preview canvas is unavailable.
The preview, PNG and PDF use the same set of 50 stitch symbols. PDF detail
pages and the legend share vector shapes that stay sharp at any zoom.
Black symbols on light backgrounds also work in grayscale. Use the overview
and legend swatches to check the full thread colors.
Select a region on the PDF overview to jump to its detail page. **Threads and
symbols** opens the legend and **Back to overview** returns to the full design.

Charts with more than 50 detail sections can be downloaded in numbered parts,
each with its own overview and full legend. Adjacent sections overlap by
10 stitches. Count the shaded strip only once. Each file links to the
sections included in that part.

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

Use **Node.js 24** on the host.

```sh
npm ci
npm run dev
```

Alternatively, start the single development container with
`docker compose up -d --build`. Use one method at a time. Both serve
[PatternCraft](http://localhost:8080) on port 8080. No database, migrations
or environment file are required. The health endpoint reports static mode.

After a dependency change, refresh the container's Linux dependencies.

```sh
docker compose up -d --build --force-recreate --renew-anon-volumes app
```

For production, `npm run build` generates the service worker from the final
Next.js chunks. Run `npm start` after the build. For a production snapshot
alongside the development server, run `npm run build:offline` on the host
and visit the [offline preview](http://localhost:8080/offline-preview/open.html).
Rebuild that snapshot when changing the editor. The preview prefers live
pages and falls back to the compiled site if development requests stall.
To check the compiled pages while online, open the
[production snapshot](http://localhost:8080/offline-preview/open.html?snapshot=1)
in a fresh browser session. This keeps the home page and editor on the
same build even when the development server's file watcher misses an edit.

## Checks

Run `npm test` and `npm run check` on the host. Run `npm run benchmark`
on the same idle machine before and after changes to the image processor.
The benchmark covers pixel art, fractional resizing, flat fills, isolated
stitches, palette reduction, thread exclusion, a photo-like gradient and a
repeated detail edit. Compare medians and output hashes for the same workload.
The browser suite also times six undo and redo actions on a 480 × 360 chart.
It checks the restored pixels and that no new worker starts during those
actions. The timings are informational and vary with the machine.

To run all browser checks against one compiled snapshot, keep the development
server running at `http://localhost:8080` and run these commands on the host.

```sh
npm run build:offline
npm run test:browser
```

The runner opens a temporary playwright-cli session, verifies the cached
release, runs the offline test first and closes the session when finished.
It uses npm to load the CLI. Set `PLAYWRIGHT_CLI` to an installed executable
for an offline run. To run individual checks, use the commands below.

With the app running, the browser tests check mobile layout, upload
rejection, cropping, sizing, palette changes, zoom, reload and all four
download signatures. The gallery test checks the size preview and the
DMC chart of every design at widths of
40, 56, 72, 100 and 137 stitches. It compares each colored stitch with the
source pixels under it and checks thread counts, isolated stitches and bare
fabric. It also checks the robot's eyes in a square crop and a PNG upload.
The recovery test simulates a lost canvas, exports the second part of a
large PDF while the preview is unavailable and checks the links in that file.
Other cases evict and restore an offline asset and compare PNG downloads
before and after highlighting one thread.

```sh
npx --yes @playwright/cli -s=pattern-smoke open http://localhost:8080
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-language.js
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-pattern.js
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-demos.js
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-dmc.js
npx --yes @playwright/cli -s=pattern-smoke run-code --filename=scripts/smoke-recovery.js
npx --yes @playwright/cli -s=pattern-smoke close
```

Test a fresh installation with the production server. For the development
preview, use `http://localhost:8080/offline-preview/open.html` in the first
command after running `npm run build:offline`. The check disconnects the
browser before the first visit to the editor and restores connectivity
when finished.

```sh
npx --yes @playwright/cli -s=offline open http://localhost:8080
npx --yes @playwright/cli -s=offline run-code --filename=scripts/smoke-offline.js
npx --yes @playwright/cli -s=offline close
```

## GitHub Pages

The [Pages workflow](.github/workflows/pages.yaml) publishes pushes to
`master` after tests, lint, type checks and static export checks pass.
To redeploy, open [Actions → Checks and GitHub Pages](https://github.com/mahenzon/embroidery-pattern-generator/actions/workflows/pages.yaml)
and choose **Run workflow** on `master`. Pull requests and manual runs on
other branches only run checks.

For a new repository, select **Settings → Pages → Build and deployment →
Source → GitHub Actions** before the first deployment. The workflow uses
GitHub's Pages URL to set the path, including for a custom domain. No
personal token, database or separate `gh-pages` branch is required.

To reproduce the project site locally with Node.js 24, run

```sh
npm ci
npm run build:pages
npm run check:pages
```

Only `out/` is published. The export excludes server routes and includes
the editor, demo images and offline service worker. The default path is
`/embroidery-pattern-generator`. For a root site, set `BASE_PATH=''` on
both the build and check commands.

## Thread colors

The palette shows the DMC threads used in your pattern, with a swatch,
number, name and stitch count for each. Adjust the color limit to trade
detail for fewer threads.

The project keeps 649 six-strand cotton codes for data verification.
DMC's product listings
include 489 solid and 19 variegated [Mouliné Spécial](https://www.dmc.com/US/en/products/mouline-special)
shades, 60 [Color Variations](https://www.dmc.com/US/en/products/mouline-color-variations)
and 24 [Coloris](https://www.dmc.com/US/en/products/mouline-coloris) codes.
The data also covers 57 historical codes, including 3880–3895. A product
listing does not guarantee local availability. Metallic, satin and other
specialty thread lines are outside this cotton chart.

Only the 489 solid shades participate in automatic matching. Turn on
**Standard DMC colors only** in advanced settings to restrict matching to
482 solids, excluding 504, 731, 776, 781, 806, 971 and 3773. These seven have
documented replacements and are still listed by DMC. Published replacements
may differ from the closest match by screen color.

The browser converts sRGB to CIELAB under D65 and uses
[CIEDE2000](https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/)
for thread selection, palette reduction, stitch assignment and substitutions.
When reducing a palette, the selection algorithm weights errors by the cube
of the color difference so a small contrasting detail can keep its own thread.
For more than 512 distinct colors, palette selection uses a histogram of up
to 4,096 average colors. Above 65,536 distinct colors, stitch assignment uses
six bits per channel while preserving exact matches to selected swatches.
Fabric removal and the minimum island size still apply independently.

While the palette is open, the worker retains the matched grid and the most
recent cleaned grid. Frequency edits reuse the latter at a cost of up to one
extra byte per stitch. Changing the detail threshold starts from the original
matched grid. Changing the thread limit or the available
DMC catalog triggers a new match. Returning to the size or crop step
releases the worker.

If matching makes no progress for two minutes, the editor stops the worker
and lets you retry. A worker creating a PDF, SAGA or Paradise file has
three minutes per download. Timeouts leave the current editor settings in place.

### Data and verification

Solid sRGB values and names are adapted from [craft-color-codes 1.1.0](https://www.npmjs.com/package/craft-color-codes/v/1.1.0)
by [MakeBead](https://makebead.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The data was reformatted and spelling and abbreviations were cleaned up.
Digital charts disagree on some RGB values. Compare actual thread with a
physical color card before buying.

Historical numbers and substitutes follow [Lord Libidan's list](https://lordlibidan.com/full-list-of-discontinued-dmc-threads/)
and [updated replacement notes](https://lordlibidan.com/discontinued-thread-replacement-update/).
Multicolor names were checked against [123Stitch Color Variations](https://123stitch.com/DMC-Color-Variations-Floss)
and [Coloris](https://123stitch.com/DMC-Coloris-Floss).

Run `npm run test:colors` offline to check the pinned code lists, every
solid swatch, 4,096 sRGB samples and the 34 published CIEDE2000 pairs. Run
`npm run check:dmc` to compare with the current public DMC product pages.
To check saved product HTML instead, pass the pages in the same order.

```sh
npm run check:dmc -- mouline-special.html mouline-color-variations.html mouline-coloris.html
```

The check reports missing or extra codes and SHA-256 digests of the sorted,
deduplicated codes. Review any changes before updating the test digests.
