// Run after installation in the isolated playwright-cli smoke session.
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const home = "http://localhost:8080/?lang=en" + (snapshot ? "&snapshot=1" : "");
  const button = name => page.getByRole("button", { name, exact: true });
  const ready = page.getByText("Ready to use offline", { exact: true });
  await page.goto(home);
  await button("Install").click();
  await ready.waitFor();
  const missing = await page.evaluate(async () => {
    const name = (await caches.keys()).find(key => key.startsWith("patterncraft:" + location.origin + "/:"));
    if (!name) throw new Error("Missing offline cache");
    const cache = await caches.open(name);
    const requests = await cache.keys();
    const asset = requests.find(request => request.url.endsWith("/icons/stitch-180.png"));
    if (!asset || !await cache.delete(asset)) throw new Error("Could not evict test asset");
    return { name, url: asset.url, count: requests.length };
  });
  const context = page.context();
  await context.setOffline(true);
  try {
    await page.reload();
    await button("Offline").click();
    await button("Retry download").waitFor();
    if (await ready.count()) throw new Error("Reported a partial cache as ready");
  } finally {
    await context.setOffline(false);
  }
  await button("Retry download").click();
  await ready.waitFor();
  await page.evaluate(async ({ name, url, count }) => {
    const cache = await caches.open(name);
    if ((await cache.keys()).length !== count || !await cache.match(url))
      throw new Error("Retry did not repair the active offline release");
  }, missing);
  await button("Close").click();
  return "Missing offline file detected and restored on retry";
}
