# PatternCraft improvement research and review

Date: 2026-10-13. Scope: existing browser-only image workflow and exports.
Research: three parallel Morpheus/Lazarus researchers; implementation: two
Lazarus coders plus the orchestrator. This is a Git project, so work is a local
diff; no Arcadia workflows, external comments, deployments, or PRs are needed.

## Accepted improvements

| Finding                                                                                                                                                            | Source                                                                                                           | Decision                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Cropping replaces the original; returning to crop cannot recover discarded areas.                                                                                  | `components/image-upload.tsx`, `components/image-cropper.tsx`                                                    | Retain source separately from crop and reset derived state on a new source.                                          |
| Returning to Size and Colors resets the user's choices. Failed image/storage operations can navigate with stale state or fail silently.                            | `components/size-config.tsx`, `components/palette-config.tsx`, `components/image-upload.tsx`                     | Restore validated settings and report failed operations; prevent continuation with stale results.                    |
| Zoom changes bitmap resolution while CSS fixes the displayed width. Canvas receives symbols and counts as a thread; 50 threads plus canvas wraps the symbol table. | `components/pattern-preview.tsx`, `lib/pattern-export.ts`                                                        | Make visible zoom proportional, bound rendering, share thread symbols and exclude canvas from stitch legends/counts. |
| Excluding every thread silently leaves all stitches; a discarded full DMC scan runs for every stitch.                                                              | `lib/color-processor.ts`                                                                                         | Return blank canvas after explicit all-thread exclusion; delete the unused computation.                              |
| Template write endpoints remain, scripts violate the required port/container policy, and environment files enter Docker build context.                             | `app/demo/`, `app/api/services/`, `components/service-catalog.tsx`, `package.json`, `.dockerignore`, `AGENTS.md` | Remove demo paths; use 8080 and Docker Compose; exclude environment files.                                           |

## Deferred

- HEIC conversion and a new color-matching algorithm: require separate product
  scope or independently demonstrated failures. Existing DMC data stays intact.
- Persisted projects, accounts, workers, new libraries, and visual redesign:
  unnecessary to fix the confirmed workflow defects.
- Static export: the existing command references a nonexistent generator;
  remove the broken shortcut instead of introducing another build mode.
- Database cleanup: route removal does not require dropping tables or migrating
  existing data. DynamoDB plumbing and protected infrastructure stay intact.

## Verification

Baseline `npm run check` and both existing color tests passed before edits.
New all-thread-exclusion regressions failed before the fix and passed afterward.
Final host checks passed: `npm test` (15 tests), `npm run check`,
`npm run check:backlog`, `npm run build`, formatting of changed files, and
`git diff --check`. Protected health, layout, and DynamoDB client are unchanged.

Playwright CLI smoke at `http://localhost:8080` passed source preservation,
recropping, size/palette restoration, visible zoom/Fit, PNG/PDF downloads,
corrupt-upload rejection, simulated quota rollback, delayed crop cancellation,
and Back from oversized dimensions. Health returned 200; `/demo` and
`/api/services` returned 404. The full workflow produced no browser exceptions.
PNG visual inspection confirmed blank canvas cells and centered thread symbols.
Desktop/mobile screenshots were inspected. At a 375-pixel viewport, Fit produced
a 311-pixel canvas without page overflow; zoom produced 89 pixels of horizontal
scroll, confirming that enlarged content remains reachable.

Three independent Lazarus review axes checked correctness, workflow, and
spec/standards/tests. Four findings were accepted and fixed: bounded-raster
symbol placement, capacity-sensitive storage rollback, blocked Back navigation,
and stale crop continuation. Reviewers rechecked their fixes and returned no
remaining findings. The orchestrator also removed canvas from the palette's DMC
list after checking the live browser.

## Limits and local runtime

Large preview/PNG/overview rasters are capped at 4096 pixels per side and 16
million pixels. Symbols are omitted below eight raster pixels per stitch; PDF
detail pages keep full symbol resolution. Height is limited to 6000 stitches,
with an explicit error and a route back to cropping for larger dimensions.
Storage rollback is best effort if storage becomes unavailable altogether.
PDF download was verified; its layout was not independently rendered.

The installed Compose crashes in its Bake backend and lacks Docker Buildx.
Local startup succeeded with
`COMPOSE_BAKE=false DOCKER_BUILDKIT=0 docker compose up -d`. Containers remain
running. Turbopack's root is set explicitly to the project directory to avoid
selecting a parent lockfile. Its production build needs host process/socket
access in this sandbox; the host build passed with that access.

The team knowledge-base registry is unconfigured. No installed session-memory
recall script was available at the documented skill path. Current repository
sources, features, backlog, and operating rules supplied the research context.
