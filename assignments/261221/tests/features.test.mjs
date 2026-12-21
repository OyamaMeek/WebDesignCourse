import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchChrome } from "./helpers/flight-page.mjs";
import { openSitePage } from "./helpers/open-page.mjs";

let browser;
before(async () => { browser = await launchChrome(); });
after(async () => { await browser.close(); });

const openPage = (path, options) => openSitePage(browser, path, options);
const viewBoxWidth = (page) => page.$eval("#atlas-svg", (svg) => Number(svg.getAttribute("viewBox").split(" ")[2]));

test("航线图：事件、行星和距离读数来自同一套数据", async () => {
  const { page, context, problems } = await openPage("flybys.html");
  try {
    await page.waitForSelector("#atlas:not([hidden])");
    assert.ok(await page.isVisible("#route-static img"), "侧视示意图仍然可见");
    assert.equal(await page.$$eval("[data-event]", (els) => els.length), 11);
    assert.equal(await page.$$eval("[data-planet-body]", (els) => els.length), 5);
    assert.equal(await page.$$eval("#atlas-events button", (els) => els.length), 11);

    await page.click('[data-event-button="neptune-v2"]');
    assert.match(await page.textContent("#atlas-info-title"), /海王星/);
    assert.equal(await page.textContent("#atlas-date"), "1989 年 8 月 25 日");
    const v2 = parseFloat(await page.textContent("#atlas-dist-v2"));
    assert.ok(v2 > 29.5 && v2 < 30.6, `海王星飞掠时 2 号距太阳 ${v2} AU`);
    assert.equal(await page.getAttribute('[data-event-button="neptune-v2"]', "aria-pressed"), "true");
    assert.match(await page.getAttribute("#atlas-info-links a:last-child", "href"), /letter\.html\?topic=neptune&probe=v2/);

    await page.click('[data-event-button="heliopause-v1"]');
    const v1 = parseFloat(await page.textContent("#atlas-dist-v1"));
    assert.ok(Math.abs(v1 - 121.6) < 0.3, `越过日球层顶时 1 号距太阳 ${v1} AU`);
    assert.ok(await viewBoxWidth(page) > 2200, "事件超出视野时自动放大视野");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("航线图：与飞掠筛选联动，选择在刷新后和跨页链接中保留", async () => {
  const { page, context, problems } = await openPage("flybys.html");
  try {
    await page.waitForSelector("#atlas:not([hidden])");
    await page.click('#planet-filter [data-planet="jupiter"]');
    assert.equal(await page.$$eval("#flyby-list > li", (els) => els.length), 2);
    assert.ok(await page.$eval('[data-planet-body="jupiter"]', (el) => el.classList.contains("is-selected")));
    assert.ok(await page.$eval('[data-event="saturn-v1"]', (el) => el.classList.contains("is-dimmed")));
    assert.match(await page.textContent("#atlas-info-title"), /木星/);

    await page.click('[data-atlas-probe="v1"]');
    assert.equal(await page.getAttribute('#probe-filter [data-probe="v1"]', "aria-pressed"), "true");
    assert.equal(await page.$$eval("#flyby-list > li", (els) => els.length), 1);
    assert.ok(await page.$eval('[data-route="v2"]', (el) => el.classList.contains("is-dimmed")));

    await page.reload();
    await page.waitForSelector("#atlas:not([hidden])");
    assert.equal(await page.getAttribute('#planet-filter [data-planet="jupiter"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('#probe-filter [data-probe="v1"]', "aria-pressed"), "true");

    await page.goto(page.url().split("?")[0] + "?planet=saturn&probe=all");
    await page.waitForSelector("#atlas:not([hidden])");
    assert.equal(await page.getAttribute('#planet-filter [data-planet="saturn"]', "aria-pressed"), "true");
    assert.equal(await page.$$eval("#flyby-list > li", (els) => els.length), 2);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("航线图：按钮缩放、拖动平移、点击行星仍然有效", async () => {
  const { page, context } = await openPage("flybys.html");
  try {
    await page.waitForSelector("#atlas:not([hidden])");
    const start = await viewBoxWidth(page);
    await page.click('[data-atlas-zoom="in"]');
    assert.ok(await viewBoxWidth(page) < start * 0.8);
    await page.click('[data-atlas-zoom="reset"]');
    assert.equal(await viewBoxWidth(page), start);

    await page.$eval(".atlas__stage", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
    const before = await page.$eval("#atlas-svg", (svg) => svg.getAttribute("viewBox"));
    const box = await page.$eval("#atlas-svg", (svg) => { const r = svg.getBoundingClientRect(); return { x: r.x + r.width * 0.7, y: r.y + r.height * 0.3 }; });
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x - 120, box.y + 40, { steps: 6 });
    await page.mouse.up();
    assert.notEqual(await page.$eval("#atlas-svg", (svg) => svg.getAttribute("viewBox")), before);

    await page.click('[data-atlas-zoom="reset"]');
    await page.click('[data-planet-body="uranus"] circle', { force: true });
    assert.equal(await page.getAttribute('#planet-filter [data-planet="uranus"]', "aria-pressed"), "true");
    assert.match(await page.textContent("#atlas-date"), /^1986 年 1 月/);
  } finally {
    await context.close();
  }
});

test("查看器：键盘切换、缩放、资料面板，关闭后焦点回到照片", async () => {
  const { page, context, problems } = await openPage("gallery.html");
  try {
    await page.click('[data-topic="all"]');
    await page.focus('[data-view="PIA00373"]');
    await page.keyboard.press("Enter");
    await page.waitForSelector(".viewer[open]:not(.is-loading)");
    assert.equal(await page.textContent("#viewer-title"), "木卫一的火山羽流");
    assert.equal(await page.textContent(".viewer__counter"), "2 / 6");
    assert.match(await page.textContent(".viewer__meta"), /旅行者 1 号.*约在最接近木星前 12 小时/s);

    await page.keyboard.press("ArrowRight");
    assert.equal(await page.textContent("#viewer-title"), "土星 B 环的辐条");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.textContent("#viewer-title"), "地球与月球同框");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.textContent(".viewer__counter"), "6 / 6", "首张向前循环到最后一张");

    await page.waitForSelector(".viewer:not(.is-loading)");
    const fit = parseInt(await page.textContent(".viewer__zoom"));
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    assert.ok(parseInt(await page.textContent(".viewer__zoom")) > fit * 2);
    assert.ok(await page.$eval(".viewer", (el) => el.classList.contains("is-zoomed")));
    await page.keyboard.press("0");
    assert.equal(parseInt(await page.textContent(".viewer__zoom")), fit);

    await page.keyboard.press("i");
    assert.ok(await page.isHidden(".viewer__info"));
    await page.keyboard.press("i");
    assert.ok(await page.isVisible(".viewer__info"));

    await page.keyboard.press("Escape");
    assert.ok(await page.isHidden(".viewer"));
    assert.equal(await page.evaluate(() => document.activeElement.dataset.view), "PIA00373");

    await page.click('[data-topic="earth"]');
    await page.click('[data-view="PIA23645"]');
    assert.equal(await page.textContent(".viewer__counter"), "2 / 2", "筛选后只浏览当前可见的照片");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("寻找地球：猜测反馈、三级提示、揭晓答案，标记可以全部撤下", async () => {
  const { page, context, problems } = await openPage("pages/pale-blue-dot.html");
  try {
    await page.waitForSelector("#finder.is-ready");
    const img = await page.$("#finder .finder__photo img");
    await page.$eval("#finder", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
    const rect = await img.boundingBox();
    await page.mouse.click(rect.x + rect.width * 0.2, rect.y + rect.height * 0.2);
    assert.match(await page.textContent("#finder-feedback"), /再往右、再往下/);

    for (let i = 1; i <= 3; i++) {
      await page.click('[data-finder="hint"]');
      assert.match(await page.textContent("#finder-feedback"), new RegExp(`提示 ${i}`));
    }
    assert.ok(await page.isDisabled('[data-finder="hint"]'));
    assert.ok(await page.isVisible(".finder__box"));

    await page.mouse.click(rect.x + rect.width * (3110 / 5230), rect.y + rect.height * (2689 / 5175));
    assert.match(await page.textContent("#finder-feedback"), /你用了 2 次和 3 条提示找到了它/);
    assert.ok(await page.isVisible(".finder__ring"));
    const ring = await page.$eval(".finder__ring", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    assert.ok(Math.abs(ring.x - (rect.x + rect.width * 0.5946)) < 2 && Math.abs(ring.y - (rect.y + rect.height * 0.5196)) < 2, "圆圈中心落在原图 (3110, 2689)");

    await page.click('[data-finder="marks"]');
    assert.ok(await page.isHidden(".finder__ring"));
    assert.ok(await page.isHidden(".finder__inset"));
    assert.equal(await page.$$eval(".finder__photo img", (els) => els.length), 1, "原图本身没有被改动");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("dsl-state-v1")).earthFound), true);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("宇宙尺度：光之尺的比例、光点按真实光速前进、1 毫米模型的数值", async () => {
  const { page, context, problems } = await openPage("signals.html");
  try {
    await page.waitForSelector("#scale.is-ready");
    assert.equal(await page.$$eval("#scale-list > li", (els) => els.length), 9);
    assert.match(await page.textContent("#scale-list"), /月球距地球 38\.4 万千米，光要走 1\.28 秒/);
    assert.match(await page.textContent("#scale-beyond"), /1977 年回望地月/);

    await page.$eval("#scale-zoom", (el) => { el.value = "9.9"; el.dispatchEvent(new Event("input")); });
    assert.match(await page.textContent("#scale-beyond"), /1 号越过日球层顶/);
    const labels = await page.$$eval(".scale__mark-label", (els) => els.map((el) => el.textContent));
    assert.ok(labels.includes("1990 年《暗淡蓝点》"), `可见标记：${labels}`);

    await page.click("#scale-launch");
    await page.waitForTimeout(1500);
    assert.match(await page.textContent("#scale-photon-status"), /已经越过月球/);
    await page.click("#scale-launch");

    // 1 毫米模型：地球直径 12,742 千米对应 1 毫米
    const model = await page.$$eval(".model strong", (els) => els.map((el) => Number(el.textContent)));
    const mm = (km) => km / 12742;
    const au = 149597870.7;
    const expected = [mm(384400) / 10, mm(au) / 1000, mm(5.2 * au) / 1000, mm(30.07 * au) / 1000, mm(6e9) / 1000, mm(121.6 * au) / 1e6];
    model.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) / expected[i] < 0.02, `第 ${i + 1} 项 ${value}，应为 ${expected[i].toFixed(2)}`));
    assert.equal(await page.$$eval(".scale__kind--real", (els) => els.length), 2);
    assert.equal(await page.$$eval(".scale__kind:not(.scale__kind--real)", (els) => els.length), 1);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("跨页状态：首页选的回望年份带到深空信号，航线图的事件带到回信", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  try {
    const home = await openPage("index.html", { context });
    await home.page.click('[data-year="1977"]');
    const signals = await openPage("signals.html", { context });
    assert.ok(await signals.page.isChecked("#scene-1977"));
    assert.match(await signals.page.textContent("#delay-result"), /39 秒/);

    const flybys = await openPage("flybys.html", { context });
    await flybys.page.waitForSelector("#atlas:not([hidden])");
    await flybys.page.click('[data-event-button="uranus-v2"]');
    const href = await flybys.page.getAttribute("#atlas-info-links a:last-child", "href");
    const letter = await openPage(href.replace(/^.*letter\.html/, "letter.html").split("?")[0], { context, query: `?${href.split("?")[1]}` });
    assert.ok(await letter.page.isChecked("#probe-v2"));
    assert.equal(await letter.page.inputValue("#topic"), "uranus");
    for (const opened of [home, signals, flybys, letter]) assert.deepEqual(opened.problems, []);
  } finally {
    await context.close();
  }
});

test("明信片：每组探测器与航程画面不同，用户点击后在本机导出 PNG", async () => {
  const { page, context, problems } = await openPage("letter.html", { query: "?probe=v2&topic=neptune" });
  try {
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.fill("#sender", "测试读者");
    await page.fill("#email", "reader@example.com");
    await page.fill("#letter-date", "2026-12-16");
    await page.fill("#message", "你好，旅行者 2 号，海王星的亮云真好看。");
    await page.check("#local-only");
    await page.click('#letter-form button[type="submit"]');
    assert.ok(await page.isVisible("#postcard-art"));
    const neptune = await page.$eval("#postcard-art", (c) => c.toDataURL());

    const others = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 200;
      const ctx = canvas.getContext("2d");
      const shots = [];
      for (const [probe, topic] of [["v1", "jupiter"], ["v2", "jupiter"], ["v1", "pale-blue-dot"], ["v1", "earth-moon"], ["v2", "uranus"], ["v1", "saturn"]]) {
        drawPostcardArt(ctx, 300, 200, probe, topic);
        shots.push(canvas.toDataURL());
      }
      return shots;
    });
    assert.equal(new Set([neptune, ...others]).size, 7, "七组画面各不相同");

    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#postcard-download")]);
    assert.equal(download.suggestedFilename(), "深空来信-v2-neptune.png");
    const file = await download.path();
    const { readFile } = await import("node:fs/promises");
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(1, 4).toString(), "PNG");
    assert.equal(bytes.readUInt32BE(16), 2400);
    assert.equal(bytes.readUInt32BE(20), 1500);
    assert.match(await page.textContent("#postcard-download-msg"), /没有上传/);
    assert.ok(requests.every((url) => /^(file|data|blob):/.test(url)), `出现了网络请求：${requests}`);
    assert.match(await page.textContent('label[for="local-only"]'), /不会上传/);
    const cardEmail = await page.evaluate(() => readPostcard().email);
    assert.equal(cardEmail, "reader@example.com");
    const emailDrawn = await page.evaluate(() => {
      const card = readPostcard();
      const withEmail = renderPostcardImage(card).toDataURL();
      const withoutEmail = renderPostcardImage({ ...card, email: "" }).toDataURL();
      return withEmail !== withoutEmail;
    });
    assert.equal(emailDrawn, true, "导出的明信片 Canvas 应绘制邮箱");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

const STORY = [
  "pages/earth-moon.html", "flybys.html", "pages/jupiter.html", "pages/saturn.html", "pages/uranus.html", "pages/neptune.html",
  "gallery.html", "pages/pale-blue-dot.html", "signals.html", "pages/dsn.html", "pages/heliopause.html", "letter.html",
];

test("故事路线：12 个章节页按顺序相连，进度条记住读过的页面，最后一章可回到序章", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    let { page } = await openPage(STORY[0], { context });
    for (let i = 0; i < STORY.length; i++) {
      assert.ok(page.url().endsWith(STORY[i]), `第 ${i + 1} 步应是 ${STORY[i]}，实际是 ${page.url()}`);
      assert.ok(await page.isVisible(".journey-bar"), `${STORY[i]} 缺少章节条`);
      assert.equal(await page.$$eval(".journey-track .is-visited", (els) => els.length) >= i + 1, true);
      if (i < STORY.length - 1) {
        await page.click(".journey-bar__btn--next");
        await page.waitForLoadState("load");
      }
    }
    assert.match(await page.textContent(".journey-end"), /最后一章/);
    assert.ok(await page.isHidden(".journey-bar__btn--next"));

    const about = await openPage("about.html", { context });
    assert.equal(await about.page.$$eval(".journey-bar", (els) => els.length), 0, "关于本站不在故事路线上");
    const home = await openPage("index.html", { context });
    assert.equal(await home.page.$$eval(".route__item.is-visited", (els) => els.length), 6, "首页章节目录标出已读");
    assert.ok(await home.page.isVisible("[data-journey-continue]"));
    assert.match(await home.page.textContent("[data-journey-continue]"), /继续上次：第 6 章 写封回信/);
  } finally {
    await context.close();
  }
});

test("继续阅读：回到读过一半的页面时提示上次的位置", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const first = await openPage("pages/saturn.html", { context });
    await first.page.evaluate(() => window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * 0.5, behavior: "instant" }));
    await first.page.waitForTimeout(400);
    await first.page.goto("about:blank");
    const again = await openPage("pages/saturn.html", { context });
    await again.page.waitForSelector(".resume-toast");
    await again.page.click(".resume-toast button:first-of-type");
    await again.page.waitForFunction(() => scrollY > 300);
  } finally {
    await context.close();
  }
});

test("声音：默认关闭，打开后说明是合成声音并记住选择", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const { page, problems } = await openPage("gallery.html", { context });
    assert.equal(await page.getAttribute(".sound-toggle", "aria-pressed"), "false");
    assert.match(await page.textContent(".sound-toggle"), /关/);
    await page.click(".sound-toggle");
    assert.equal(await page.getAttribute(".sound-toggle", "aria-pressed"), "true");
    assert.match(await page.textContent("body"), /合成/);
    const next = await openPage("signals.html", { context });
    assert.equal(await next.page.getAttribute(".sound-toggle", "aria-pressed"), "true");
    await next.page.click(".sound-toggle");
    assert.equal(await next.page.getAttribute(".sound-toggle", "aria-pressed"), "false");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("首页三维：隐藏的字幕不能被键盘聚焦，三维失败时页面不留空白滚动", async () => {
  const { page, context } = await openPage("index.html", { debug: true });
  try {
    await page.waitForSelector("#flight.is-ready", { timeout: 60000 });
    const hiddenFocusable = await page.$$eval(".caption", (els) => els.filter((el) => !el.checkVisibility({ opacityProperty: true }) && !el.inert).length);
    assert.equal(hiddenFocusable, 0, "不可见的字幕都设置了 inert");
  } finally {
    await context.close();
  }

  const init = () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : original.call(this, type, ...rest);
    };
  };
  const failed = await openPage("index.html", { init });
  try {
    await failed.page.waitForSelector("#flight.is-fallback", { timeout: 30000 });
    const height = await failed.page.$eval("#flight", (el) => el.getBoundingClientRect().height);
    assert.ok(height < 800 * 2, `三维失败后飞掠区高度 ${height}，不应保留滚动动画的空白`);
    assert.equal(await failed.page.$$eval(".caption", (els) => els.filter((el) => el.inert).length), 0, "失败后字幕全部可读可聚焦");
    await failed.page.$eval("#explorer", (el) => el.scrollIntoView({ behavior: "instant" }));
    await failed.page.waitForSelector("#explorer.is-fallback", { timeout: 30000 });
    await failed.page.click('[data-part="record"]');
    assert.match(await failed.page.textContent(".explorer__info-title"), /金唱片/);
  } finally {
    await failed.context.close();
  }
});

test("首页三维拆解：点部件后镜头飞向部件并显示说明，复位回到全景", async () => {
  const { page, context, problems } = await openPage("index.html", { debug: true });
  try {
    await page.$eval("#explorer", (el) => el.scrollIntoView({ behavior: "instant" }));
    await page.waitForSelector("#explorer.is-ready", { timeout: 60000 });
    assert.equal(await page.$$eval("[data-part]", (els) => els.length), 8);
    await page.click('[data-part="hga"]');
    assert.equal(await page.getAttribute('[data-part="hga"]', "aria-pressed"), "true");
    assert.match(await page.textContent(".explorer__info-title"), /高增益天线/);
    // SwiftShader 下单帧可能超过 0.1 秒，动画按帧推进会比 1.1 秒更长，因此等镜头动画结束而不是等固定时长
    await page.waitForFunction(() => !window.__explorer.state.tween, null, { timeout: 15000 });
    const target = await page.evaluate(() => window.__explorer.state.controls.target.toArray());
    const expected = await page.evaluate(() => window.__explorer.PARTS.hga.target);
    assert.ok(target.every((v, i) => Math.abs(v - expected[i]) < 0.05), `镜头目标 ${target}`);
    await page.click('[data-explorer="reset"]');
    assert.equal(await page.getAttribute('[data-part="hga"]', "aria-pressed"), "false");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("找不到页面：辅助页提供回到首页和故事起点的入口", async () => {
  const { page, context, problems } = await openPage("404.html");
  try {
    assert.match(await page.textContent("h1"), /没有到达/);
    assert.equal(await page.getAttribute(".lost__links a.btn--primary", "href"), "index.html");
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
});

test("航线图：375 像素宽度下文字不小于 12 像素，地图占据大半屏", async () => {
  const { page, context } = await openPage("flybys.html", { viewport: { width: 375, height: 812 } });
  try {
    await page.waitForSelector("#atlas:not([hidden])");
    const sizes = await page.$$eval(".atlas__label", (els) => els.map((el) => el.getBoundingClientRect().height));
    assert.ok(Math.min(...sizes) >= 12, `最小文字高度 ${Math.min(...sizes)}`);
    const stage = await page.$eval(".atlas__stage", (el) => el.getBoundingClientRect().height);
    assert.ok(stage >= 812 * 0.6, `地图高度 ${stage}`);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.equal(width, 375);
  } finally {
    await context.close();
  }
});
