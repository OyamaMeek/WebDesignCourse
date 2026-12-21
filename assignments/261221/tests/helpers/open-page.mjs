import { routeDebugBundle, siteUrl } from "./flight-page.mjs";

// 每个页面都在 file:// 下打开：记录控制台错误、脚本异常、加载失败和任何非本地请求
export async function openSitePage(browser, path, options = {}) {
  const context = options.context ?? await browser.newContext({
    viewport: options.viewport ?? { width: 1280, height: 800 },
    reducedMotion: options.reducedMotion ?? "no-preference",
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`failed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push(`remote: ${r.url()}`); });
  if (options.init) await page.addInitScript(options.init);
  if (options.debug) await routeDebugBundle(page);
  await page.goto(siteUrl(path) + (options.query ?? ""));
  return { page, context, problems };
}
