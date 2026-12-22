import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { launchChrome, siteUrl } from "./helpers/flight-page.mjs";
import { openSitePage } from "./helpers/open-page.mjs";

const PAGES = [
  "index.html", "flybys.html", "gallery.html", "signals.html", "letter.html", "about.html",
  "pages/jupiter.html", "pages/saturn.html", "pages/uranus.html", "pages/neptune.html",
  "pages/earth-moon.html", "pages/pale-blue-dot.html", "pages/dsn.html", "pages/heliopause.html",
];

let browser;
before(async () => { browser = await launchChrome(); });
after(async () => { await browser.close(); });

const openPage = (path, options) => openSitePage(browser, path, options);

test("14 个页面离线打开无错误，站内链接、锚点和资源都存在", async () => {
  const ids = new Map();
  const targets = [];
  for (const path of PAGES) {
    const { page, context, problems } = await openPage(path);
    await page.waitForLoadState("load");
    if (path === "index.html") await page.waitForSelector("#flight.is-ready", { timeout: 60000 });
    assert.deepEqual(problems, [], `${path} 有错误`);
    assert.ok(page.url().startsWith("file://"));
    ids.set(siteUrl(path), new Set(await page.$$eval("[id]", (els) => els.map((e) => e.id))));
    const refs = await page.$$eval("a[href], img[src], link[href], script[src]", (els) =>
      els.map((e) => ({ tag: e.tagName, url: e.href || e.src })));
    for (const ref of refs) if (ref.url.startsWith("file:")) targets.push({ from: path, ...ref });
    const placeholder = await page.evaluate(() => document.body.innerText.match(/TODO|lorem|example\.com/i)?.[0] ?? null);
    assert.equal(placeholder, null, `${path} 残留示例文字`);
    await context.close();
  }
  for (const { from, url } of targets) {
    const [file, anchor] = url.split("#");
    assert.ok(existsSync(fileURLToPath(file)), `${from} 引用的 ${url} 不存在`);
    if (anchor) assert.ok(ids.get(file)?.has(decodeURIComponent(anchor)), `${from} 的锚点 ${url} 不存在`);
  }
});

test("375 像素宽度下 14 个页面都没有横向滚动", async () => {
  for (const path of PAGES) {
    const { page, context } = await openPage(path, { viewport: { width: 375, height: 812 } });
    await page.waitForLoadState("load");
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= 375, `${path} 页面宽度 ${width}`);
    await context.close();
  }
});

test("14 个页面使用同一个旅行者号 SVG 标识与字标，标识与文字垂直居中", async () => {
  for (const path of PAGES) {
    const { page, context } = await openPage(path);
    await page.waitForLoadState("load");
    const brand = await page.$eval(".site-header .brand", (a) => {
      const mark = a.querySelector("img.brand__mark");
      const name = a.querySelector(".brand__name");
      const box = (el) => el.getBoundingClientRect();
      return {
        children: a.children.length,
        src: mark?.getAttribute("src").replace(/^\.\.\//, ""),
        alt: mark?.getAttribute("alt"),
        loaded: mark ? mark.complete && mark.naturalWidth > 0 : false,
        size: mark ? [box(mark).width, box(mark).height] : null,
        markCenter: mark ? box(mark).top + box(mark).height / 2 : null,
        name: name?.textContent,
        nameCenter: name ? box(name).top + box(name).height / 2 : null,
        text: a.textContent.trim(),
      };
    });
    assert.equal(brand.children, 2, `${path} 品牌标识应只有图形和字标`);
    assert.equal(brand.src, "images/brand-mark.svg", `${path} 标识来源`);
    assert.equal(brand.alt, "", `${path} 标识是装饰图，名称由字标提供`);
    assert.ok(brand.loaded, `${path} 标识未加载`);
    for (const side of brand.size) assert.ok(side >= 26 && side <= 32, `${path} 标识尺寸 ${brand.size}`);
    assert.equal(brand.name, "深空来信");
    assert.equal(brand.text, "深空来信");
    assert.ok(Math.abs(brand.markCenter - brand.nameCenter) <= 1, `${path} 标识与字标没有垂直居中`);
    await context.close();
  }
});

test("飞掠年表：两个条件筛选，连续三轮结果稳定", async () => {
  const { page, context, problems } = await openPage("flybys.html");
  const count = async () => {
    const shown = await page.$$eval("#flyby-list > li", (els) => els.length);
    const label = await page.textContent("#flyby-count strong");
    assert.equal(String(shown), label);
    return shown;
  };
  for (let round = 0; round < 3; round++) {
    assert.equal(await count(), 6);
    await page.click('[data-probe="v1"]');
    assert.equal(await count(), 2);
    await page.click('[data-probe="v2"]');
    assert.equal(await count(), 4);
    await page.click('[data-probe="v1"]');
    await page.click('[data-planet="uranus"]');
    assert.equal(await count(), 0);
    assert.ok(await page.isVisible("#flyby-empty"));
    assert.match(await page.textContent("#flyby-empty-text"), /旅行者 1 号没有飞过/);
    assert.equal(await page.getAttribute('[data-planet="uranus"]', "aria-pressed"), "true");
    await page.click("#flyby-clear");
    assert.equal(await count(), 6);
    assert.ok(await page.isHidden("#flyby-empty"));
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test("影像档案：照片网格与资料表同步切换", async () => {
  const { page, context, problems } = await openPage("gallery.html");
  for (const [topic, expected] of [["all", 6], ["planets", 4], ["earth", 2], ["all", 6]]) {
    await page.click(`[data-topic="${topic}"]`);
    assert.equal(await page.$$eval("#gallery-grid > .plate", (els) => els.length), expected);
    assert.equal(await page.$$eval("#gallery-body > tr", (els) => els.length), expected);
    assert.equal(await page.textContent("#gallery-count strong"), String(expected));
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test("深空信号：四种组合的光行时", async () => {
  const { page, context, problems } = await openPage("signals.html");
  const cases = [
    ["#scene-1977", "#trip-one", "约 39 秒", "1977 年的这束信号，出发后多久能抵达地球？"],
    ["#scene-1977", "#trip-round", "约 1 分 18 秒", "1977 年的这束信号，出发后多久能抵达地球？"],
    ["#scene-1990", "#trip-one", "约 5 小时 33 分 20 秒", "1990 年的这束信号，出发后多久能抵达地球？"],
    ["#scene-1990", "#trip-round", "约 11 小时 6 分 40 秒", "1990 年的这束信号，出发后多久能抵达地球？"],
  ];
  for (const [scene, trip, expected, expectedTitle] of cases) {
    await page.check(scene);
    await page.check(trip);
    assert.equal(await page.textContent("#delay-result"), expected);
    assert.equal(await page.textContent("main h1"), expectedTitle);
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test("回信：校验函数覆盖 12 种组合与长度边界", async () => {
  const { page, context, problems } = await openPage("letter.html");
  const results = await page.evaluate(() => {
    const ok = "我想告诉你地球上的人还记得你。";
    const combos = [];
    for (const probe of ["v1", "v2"]) {
      for (const topic of ["earth-moon", "jupiter", "saturn", "uranus", "neptune", "pale-blue-dot"]) {
        combos.push(checkLetter(probe, topic, ok));
      }
    }
    return {
      combos,
      len0: checkLetter("v2", "neptune", ""),
      len1: checkLetter("v2", "neptune", "a"),
      len300: checkLetter("v2", "neptune", "a".repeat(300)),
      len301: checkLetter("v2", "neptune", "a".repeat(301)),
      spaces: checkLetter("v2", "neptune", " ".repeat(40)),
      padded: checkLetter("v2", "neptune", "   a   "),
      noProbe: checkLetter("", "neptune", "a".repeat(20)),
      noTopic: checkLetter("v1", "", "a".repeat(20)),
    };
  });
  assert.equal(results.combos.filter((r) => r === "").length, 8);
  assert.equal(results.combos.filter((r) => r !== "").length, 4);
  assert.notEqual(results.len0, "");
  assert.equal(results.len1, "");
  assert.equal(results.len300, "");
  assert.notEqual(results.len301, "");
  assert.notEqual(results.spaces, "");
  assert.equal(results.padded, "");
  assert.notEqual(results.noProbe, "");
  assert.notEqual(results.noTopic, "");
  assert.deepEqual(problems, []);
  await context.close();
});

test("回信：原生校验先拦截，业务校验随后判断组合与去空白长度", async () => {
  const { page, context, problems } = await openPage("letter.html");
  const submit = () => page.click('#letter-form button[type="submit"]');
  const focusedId = () => page.evaluate(() => document.activeElement.id);
  const validity = (selector) => page.$eval(selector, (el) => {
    const { valueMissing, tooShort, typeMismatch, valid } = el.validity;
    return { valueMissing, tooShort, typeMismatch, valid };
  });
  await page.evaluate(() => {
    window.submitCount = 0;
    document.getElementById("letter-form").addEventListener("submit", () => window.submitCount++);
  });
  const submitCount = () => page.evaluate(() => window.submitCount);

  assert.equal(await page.$eval("#letter-form", (form) => form.noValidate), false);
  const constraints = await page.$eval("#letter-form", (form) => ({
    sender: [form.sender.required, form.sender.maxLength],
    email: [form.email.type, form.email.required],
    message: [form.message.required, form.message.minLength, form.message.maxLength],
    labels: [...form.querySelectorAll("input, select, textarea")].every((el) => el.labels.length === 1 && el.labels[0].htmlFor === el.id),
  }));
  assert.deepEqual(constraints.sender, [true, 20]);
  assert.deepEqual(constraints.email, ["email", true]);
  assert.deepEqual(constraints.message, [true, 1, 300]);
  assert.ok(constraints.labels, "每个控件都由一个 label[for] 关联");

  await submit();
  assert.equal(await submitCount(), 0, "空表单被原生校验拦截");
  assert.equal(await focusedId(), "sender");
  assert.equal((await validity("#sender")).valueMissing, true);
  assert.ok(await page.isHidden("#letter-msg"));

  await page.fill("#sender", "     ");
  await page.fill("#email", "reader example.com");
  assert.equal((await validity("#email")).typeMismatch, true);
  await page.fill("#email", "reader@example");
  await page.check("#probe-v1");
  await page.selectOption("#topic", "uranus");
  await page.fill("#message", "你好");
  await page.check("#local-only");
  await submit();
  assert.equal(await submitCount(), 1, "署名全为空白由 JS 去空白检查拦截");
  assert.equal(await focusedId(), "sender");
  assert.match(await page.textContent("#letter-msg"), /请填写署名/);

  await page.fill("#sender", "  测试读者  ");
  await submit();
  assert.equal(await focusedId(), "email", "缺少点号的邮箱由 JS 拦截");
  assert.match(await page.textContent("#letter-msg"), /请填写完整的邮箱地址/);

  await page.fill("#email", "reader@example.com");
  assert.equal((await validity("#email")).valid, true);
  await page.fill("#message", "");
  assert.equal((await validity("#message")).valueMissing, true);
  await submit();
  assert.equal(await focusedId(), "message");
  assert.equal(await submitCount(), 2, "空正文被原生校验拦截，不触发 submit");

  const message = "<b>你好</b>，旅行者 2 号，天王星的暗环很好看。";
  await page.fill("#message", `  ${message}  `);
  await page.uncheck("#local-only");
  await submit();
  assert.equal(await focusedId(), "local-only");
  assert.equal(await submitCount(), 2);

  await page.check("#local-only");
  await submit();
  assert.equal(await submitCount(), 3, "原生校验通过后进入业务校验");
  assert.equal(await focusedId(), "probe-v1");
  assert.match(await page.textContent("#letter-msg"), /旅行者 1 号没有飞过/);

  await page.fill("#sender", "");
  assert.ok(await page.isHidden("#letter-msg"), "修改输入时自动撤下旧的业务提示");
  await submit();
  assert.equal(await focusedId(), "sender");
  await page.fill("#sender", "  测试读者  ");

  await page.check("#probe-v2");
  await page.fill("#message", "     ");
  assert.equal((await validity("#message")).valid, true, "5 个空格通过原生校验");
  await submit();
  assert.equal(await focusedId(), "message");
  assert.match(await page.textContent("#letter-msg"), /至少 1 个字符.*0 个/);

  await page.fill("#message", `  ${message}  `);
  await submit();
  assert.ok(await page.isVisible("#postcard"));
  assert.ok(await page.isHidden("#letter-msg"));
  assert.equal(await page.textContent("#postcard-body"), message);
  assert.equal(await page.$$eval("#postcard-body b", (els) => els.length), 0);
  assert.equal(await page.textContent("#postcard-sender"), "测试读者");
  assert.equal(await page.textContent("#postcard-email"), "reader@example.com");
  assert.equal(await page.textContent("#postcard-to"), "旅行者 2 号");
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const card = document.getElementById("postcard");
      const stamp = document.getElementById("postcard-stamp");
      const cardBox = card.getBoundingClientRect();
      const box = stamp.getBoundingClientRect();
      return {
        card: getComputedStyle(card).position,
        stamp: getComputedStyle(stamp).position,
        split: getComputedStyle(document.querySelector(".split")).display,
        columns: getComputedStyle(document.querySelector(".split")).gridTemplateColumns.split(" ").length,
        insideCard: box.top >= cardBox.top && box.bottom <= cardBox.bottom && box.right <= cardBox.right,
      };
    });
    assert.deepEqual(layout, { card: "relative", stamp: "absolute", split: "grid", columns: width === 1440 ? 2 : 1, insideCard: true }, `宽度 ${width}`);
  }

  await page.type("#message", "！");
  assert.ok(await page.isHidden("#postcard"));
  assert.ok(await page.isVisible("#preview-empty"));

  await submit();
  assert.ok(await page.isVisible("#postcard"));
  await page.click('#letter-form button[type="reset"]');
  assert.ok(await page.isHidden("#postcard"));
  assert.equal(await page.inputValue("#message"), "");
  assert.ok(await page.isHidden("#letter-msg"));
  assert.deepEqual(problems, []);
  await context.close();
});

test("关于本站：任务人员铭牌离线显示，GitHub 链接指向作者主页", async (t) => {
  const { page, context, problems } = await openPage("about.html");
  t.after(() => context.close());
  const badge = page.locator("#team .operator");
  assert.equal(await badge.count(), 1, "作者与分工缺少任务人员铭牌");
  const text = await badge.innerText();
  for (const value of ["任务负责人", "应明远", "269050342", "26905103", "@OyamaMeek"]) {
    assert.ok(text.includes(value), `铭牌缺少 ${value}`);
  }
  assert.ok(await badge.locator("img").evaluate((img) => img.complete && img.naturalWidth > 0));
  const link = badge.getByRole("link", { name: /GitHub/ });
  assert.equal(await link.getAttribute("href"), "https://github.com/OyamaMeek");
  assert.equal(await link.getAttribute("target"), "_blank");
  assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await badge.evaluate((el) => el.scrollWidth <= el.clientWidth), `铭牌溢出 ${width}px`);
    const card = await badge.boundingBox();
    const table = await page.locator("#team table").boundingBox();
    assert.ok(card.y + card.height <= table.y);
  }
  assert.deepEqual(problems, []);
});

test("关于本站：语义结构、两张回望照片、站内外链接、嵌套站点地图与表格", async () => {
  const { page, context, problems } = await openPage("about.html");
  await page.waitForLoadState("load");
  const info = await page.evaluate(() => {
    const idea = document.getElementById("idea");
    const figures = [...idea.querySelectorAll(".about-photos > figure")].map((f) => {
      const img = f.querySelector("img");
      return {
        src: img.getAttribute("src"),
        loaded: img.complete && img.naturalWidth > 0,
        alt: img.alt,
        caption: f.querySelector(":scope > figcaption")?.textContent.trim() ?? "",
        links: [...f.querySelectorAll("figcaption a")].map((a) => a.getAttribute("href")),
      };
    });
    const hrefs = [...idea.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    const headings = [...document.querySelectorAll("main h1, main h2, main h3")].map((h) => h.tagName);
    return {
      landmarks: ["body > header", "body > header nav.site-nav", "body > main", "body > footer"].map((s) => !!document.querySelector(s)),
      h1: document.querySelectorAll("main h1").length,
      firstHeading: headings[0],
      ideaH3: idea.querySelectorAll("h3").length,
      figures,
      hrefs,
      sitemapDepth: document.querySelectorAll("#sitemap ul ul ul li").length,
      tables: [...document.querySelectorAll("#team table, #credits table")].map((t) => ({
        parts: ["caption", "thead", "tbody"].every((s) => t.querySelector(s)),
        scopes: [...t.querySelectorAll("th")].every((th) => th.getAttribute("scope") === (th.closest("thead") ? "col" : "row")),
      })),
      external: [...document.querySelectorAll('main a[href^="https://"]')].map((a) => new URL(a.href).hostname),
    };
  });
  assert.deepEqual(info.landmarks, [true, true, true, true]);
  assert.equal(info.h1, 1);
  assert.equal(info.firstHeading, "H1");
  assert.ok(info.ideaH3 >= 1, "选题立意需要 h3 小标题");
  assert.deepEqual(info.figures.map((f) => f.src), ["images/earth-moon.jpg", "images/pale-blue-dot.jpg"]);
  for (const f of info.figures) {
    assert.ok(f.loaded, `${f.src} 未加载`);
    assert.ok(f.alt.length >= 20, `${f.src} 的 alt 过短：${f.alt}`);
    assert.ok(f.caption.length > 0, `${f.src} 缺少 figcaption`);
  }
  assert.ok(info.figures[0].caption.includes("1977"));
  assert.ok(info.figures[1].caption.includes("1990"));
  assert.ok(info.figures[0].links.includes("pages/earth-moon.html"));
  assert.ok(info.figures[1].links.includes("pages/pale-blue-dot.html"));
  for (const href of ["flybys.html", "gallery.html", "signals.html", "letter.html"]) {
    assert.ok(info.hrefs.includes(href), `选题立意缺少站内链接 ${href}`);
  }
  assert.ok(info.hrefs.some((h) => /^https:\/\/science\.nasa\.gov\//.test(h)), "选题立意缺少 NASA 链接");
  assert.ok(info.hrefs.some((h) => /^https:\/\/voyager\.jpl\.nasa\.gov\//.test(h)), "选题立意缺少 JPL 链接");
  assert.ok(info.external.includes("voyager.jpl.nasa.gov"));
  assert.ok(info.sitemapDepth >= 8, "站点地图应为三层嵌套列表");
  assert.equal(info.tables.length, 2);
  for (const t of info.tables) assert.deepEqual(t, { parts: true, scopes: true });

  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const grid = getComputedStyle(document.querySelector("#idea .about-photos"));
      const wrap = document.querySelector("#credits .table-wrap--wide");
      return {
        display: grid.display,
        columns: grid.gridTemplateColumns.split(" ").length,
        wrapOverflow: getComputedStyle(wrap).overflowX,
        wrapScrolls: wrap.scrollWidth > wrap.clientWidth,
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    assert.equal(layout.display, "grid");
    assert.equal(layout.columns, width === 1440 ? 2 : 1, `宽度 ${width}`);
    assert.equal(layout.wrapOverflow, "auto");
    if (width === 375) assert.ok(layout.wrapScrolls, "窄屏宽表应在容器内横向滚动");
    assert.ok(layout.pageWidth <= width, `宽度 ${width} 页面横向溢出 ${layout.pageWidth}`);
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test("影像解读：说明面板可用 Enter 和空格展开收起", async () => {
  for (const path of ["pages/earth-moon.html", "pages/pale-blue-dot.html"]) {
    const { page, context, problems } = await openPage(path);
    const button = page.locator(".note-toggle").first();
    const panelId = await button.getAttribute("aria-controls");
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.ok(await page.isHidden(`#${panelId}`));
    await button.focus();
    await page.keyboard.press("Enter");
    assert.equal(await button.getAttribute("aria-expanded"), "true");
    assert.ok(await page.isVisible(`#${panelId}`));
    assert.match(await button.textContent(), /^收起/);
    await page.keyboard.press("Space");
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.ok(await page.isHidden(`#${panelId}`));
    assert.deepEqual(problems, []);
    await context.close();
  }
});

test("首页：回望年份切换，跳到照片后焦点落在照片标题", async () => {
  const { page, context, problems } = await openPage("index.html");
  await page.click("#jump-photo");
  await page.waitForFunction(() => document.activeElement?.id === "lookback-title");
  await page.click('[data-year="1977"]');
  assert.match(await page.getAttribute("#lookback-img", "src"), /earth-moon\.jpg$/);
  assert.equal(await page.getAttribute('[data-year="1977"]', "aria-pressed"), "true");
  await page.click('[data-year="1990"]');
  assert.match(await page.getAttribute("#lookback-img", "src"), /pale-blue-dot\.jpg$/);
  assert.equal(await page.textContent("#lookback-title"), "你能找到地球吗？");
  assert.deepEqual(problems, []);
  await context.close();
});

test("首页三维：开场交给滚动，暂停冻结画面，拖动后回弹，按钮绕看", async () => {
  const { page, context, problems } = await openPage("index.html", { debug: true });
  await page.waitForSelector("#flight.is-ready", { timeout: 60000 });
  assert.ok(await page.isHidden(".flight__status"));
  assert.ok(await page.isVisible(".flight__controls"));
  assert.equal(await page.evaluate(() => window.__flight.state.introWeight), 1);
  await page.waitForFunction(() => window.__flight.state.introWeight === 0, null, { timeout: 15000 });

  const scrollTo = (p) => page.evaluate((p) => {
    const root = document.getElementById("flight");
    window.scrollTo(0, root.offsetTop + p * (root.offsetHeight - window.innerHeight));
  }, p);
  await scrollTo(0.5);
  await page.waitForFunction(() => Math.abs(window.__flight.state.shownProgress - 0.5) < 0.01, null, { timeout: 15000 });
  assert.ok(await page.evaluate(() => document.querySelector('.caption[data-from="0.34"]').classList.contains("is-active")));

  await page.click('[data-action="pause"]');
  assert.equal(await page.getAttribute('[data-action="pause"]', "aria-pressed"), "true");
  await scrollTo(0.2);
  await page.waitForTimeout(600);
  const paused = await page.evaluate(() => window.__flight.state.shownProgress);
  assert.ok(Math.abs(paused - 0.5) < 0.01, `暂停后画面仍随滚动变化 ${paused}`);
  assert.ok(await page.evaluate(() => document.querySelector('.caption[data-from="0"]').classList.contains("is-active")), "暂停后字幕没有跟随页面位置");
  await page.click('[data-action="pause"]');
  await page.waitForFunction(() => Math.abs(window.__flight.state.shownProgress - 0.2) < 0.01, null, { timeout: 15000 });

  await page.click('[data-action="right"]');
  assert.ok(Math.abs(await page.evaluate(() => window.__flight.state.keyYaw) - (12 * Math.PI) / 180) < 1e-6);
  await page.click('[data-action="reset"]');
  assert.equal(await page.evaluate(() => window.__flight.state.keyYaw), 0);

  const box = await page.locator(".flight__canvas").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 200, box.y + box.height / 2, { steps: 5 });
  const dragged = await page.evaluate(() => window.__flight.state.dragYaw);
  assert.ok(dragged > 0.1, `拖动没有改变观察角 ${dragged}`);
  await page.mouse.up();
  await page.waitForFunction(() => window.__flight.state.dragYaw === 0, null, { timeout: 10000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test("首页三维：减少动态时先显示静帧与全部字幕，点开后可查看", async () => {
  const { page, context, problems } = await openPage("index.html", { reducedMotion: "reduce", debug: true });
  await page.waitForLoadState("load");
  assert.ok(await page.isVisible("#flight-open"));
  assert.ok(await page.isVisible(".flight__cover"));
  assert.equal(await page.$$eval(".caption", (els) => els.filter((e) => e.checkVisibility()).length), 4);
  assert.equal(await page.evaluate(() => document.getElementById("flight").classList.contains("is-ready")), false);
  await page.click("#flight-open");
  await page.waitForSelector("#flight.is-ready", { timeout: 60000 });
  assert.ok(await page.isHidden('[data-action="pause"]'));
  assert.equal(await page.evaluate(() => window.__flight.state.introWeight), 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test("首页三维：不支持 WebGL 2 时保留封面与入口并说明原因", async () => {
  const init = () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : original.call(this, type, ...rest);
    };
  };
  const { page, context, problems } = await openPage("index.html", { init });
  await page.waitForSelector("#flight.is-fallback", { timeout: 30000 });
  assert.match(await page.textContent(".flight__status"), /不支持 WebGL 2/);
  assert.ok(await page.isVisible(".flight__cover"));
  assert.ok(await page.evaluate(() => document.querySelector(".flight__cover").naturalWidth > 0));
  assert.ok(await page.isVisible("#jump-photo"));
  assert.deepEqual(problems.filter((p) => !p.includes("NO_WEBGL2")), []);
  await context.close();
});
