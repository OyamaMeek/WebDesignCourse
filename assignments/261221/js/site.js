// 全站共用：跨页状态、叙事路线（章节进度、上一步与下一步、继续探索）和阅读位置
const STATE_KEY = "dsl-state-v1";
const SITE_ROOT = new URL("..", document.currentScript.src);
const PAGE_KEY = decodeURIComponent(new URL(location.href).pathname).slice(decodeURIComponent(SITE_ROOT.pathname).length) || "index.html";

// 13 步故事路线：序章在首页，正文六章，关于本站是附录不在路线内
const JOURNEY_CHAPTERS = [
  { title: "序章", subtitle: "飞越土星", steps: [{ page: "index.html", label: "飞越土星", teaser: "跟着旅行者 1 号掠过土星环，再在 1990 年回望地球。" }] },
  { title: "离开地球", subtitle: "1977", steps: [{ page: "pages/earth-moon.html", label: "同框的地球和月球", teaser: "发射 13 天后，它第一次回头，把地球和月球拍进同一张照片。" }] },
  { title: "行星飞掠", subtitle: "1979—1989", steps: [
    { page: "flybys.html", label: "两条航线", teaser: "在星图上拖动时间，看两艘探测器在哪里分道扬镳。" },
    { page: "pages/jupiter.html", label: "木星", teaser: "木卫一的边缘外，一团暗影正在升起。" },
    { page: "pages/saturn.html", label: "土星", teaser: "为了土卫六，1 号离开了行星所在的平面。" },
    { page: "pages/uranus.html", label: "天王星", teaser: "最暗的环，在最亮的云前显出身形。" },
    { page: "pages/neptune.html", label: "海王星", teaser: "最后一颗行星，大暗斑旁边浮着白云。" },
  ] },
  { title: "影像发现", subtitle: "六张原图", steps: [{ page: "gallery.html", label: "影像展厅", teaser: "像参观摄影展一样，逐张放大从深空传回的原图。" }] },
  { title: "最后的回望", subtitle: "1990", steps: [{ page: "pages/pale-blue-dot.html", label: "寻找地球", teaser: "60 亿千米外的一张照片，地球不到一个像素。你能找到它吗？" }] },
  { title: "深空通信", subtitle: "光要飞多久", steps: [
    { page: "signals.html", label: "信号与尺度", teaser: "把距离换成光要飞的时间，再把地球缩成一粒沙。" },
    { page: "pages/dsn.html", label: "接收照片", teaser: "三处天线接力，把微弱的信号从深空接回来。" },
    { page: "pages/heliopause.html", label: "星际边界", teaser: "相机关闭以后，仪器告诉我们它已进入星际空间。" },
  ] },
  { title: "写下回信", subtitle: "终章", steps: [{ page: "letter.html", label: "写封回信", teaser: "选一艘探测器和一段航程，生成一张只留在本机的明信片。" }] },
];

const JOURNEY_STEPS = [];
JOURNEY_CHAPTERS.forEach((chapter, c) => {
  chapter.steps.forEach((step, s) => JOURNEY_STEPS.push({ ...step, chapter: c, chapterTitle: chapter.title, index: s, count: chapter.steps.length }));
});

function readSiteState() {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY)) ?? {};
  } catch {
    // 存储损坏或被浏览器禁用时，按首次访问处理
    return {};
  }
}

function writeSiteState(patch) {
  const next = { ...readSiteState(), ...patch };
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式下无法保存，只影响跨页记忆，不影响当前页面
  }
  return next;
}

// 地址参数优先于本地记忆：从其他栏目点进来时，按链接给出的年份、行星或情景打开
function readSiteParam(name) {
  return new URL(location.href).searchParams.get(name);
}

function siteHref(page) {
  return new URL(page, SITE_ROOT).href;
}

function currentStepIndex() {
  return JOURNEY_STEPS.findIndex((step) => step.page === PAGE_KEY);
}

function markVisited(index) {
  const visited = new Set(readSiteState().visited ?? []);
  visited.add(JOURNEY_STEPS[index].page);
  // 首页是目录：打开它不覆盖“上次读到哪一章”，否则首页的“继续上次”永远指向首页自己
  const patch = index > 0 ? { lastStep: JOURNEY_STEPS[index].page } : {};
  writeSiteState({ visited: [...visited], ...patch });
}

function createStepLink(step, direction) {
  const link = document.createElement("a");
  link.className = `journey-link journey-link--${direction}`;
  link.href = siteHref(step.page);
  const kicker = document.createElement("span");
  kicker.className = "journey-link__kicker";
  kicker.textContent = direction === "next" ? `下一步 · 第 ${step.chapter} 章 ${step.chapterTitle}` : `上一步 · ${step.chapterTitle}`;
  if (step.chapter === 0) kicker.textContent = `${direction === "next" ? "下一步" : "上一步"} · 序章`;
  const label = document.createElement("span");
  label.className = "journey-link__label";
  label.textContent = step.label;
  link.append(kicker, label);
  if (direction === "next") {
    const teaser = document.createElement("span");
    teaser.className = "journey-link__teaser";
    teaser.textContent = step.teaser;
    link.append(teaser);
  }
  return link;
}

function createProgressTrack(activeIndex, visited) {
  // 进度格只服务指针操作，键盘与读屏用文字位置和上一步、下一步
  const track = document.createElement("ol");
  track.className = "journey-track";
  track.setAttribute("aria-hidden", "true");
  JOURNEY_STEPS.forEach((step, i) => {
    const item = document.createElement("li");
    item.className = "journey-track__step";
    if (visited.has(step.page)) item.classList.add("is-visited");
    if (i === activeIndex) item.classList.add("is-current");
    if (i > 0 && JOURNEY_STEPS[i - 1].chapter !== step.chapter) item.classList.add("is-chapter-start");
    const link = document.createElement("a");
    link.href = siteHref(step.page);
    link.tabIndex = -1;
    link.title = `${step.chapter === 0 ? "序章" : `第 ${step.chapter} 章`} ${step.label}${visited.has(step.page) ? "（已读）" : ""}`;
    item.append(link);
    track.append(item);
  });
  return track;
}

// 页头下方的章节条：当前章节、全程进度、上一步与下一步
function renderJourneyBar(index) {
  const step = JOURNEY_STEPS[index];
  const visited = new Set(readSiteState().visited ?? []);
  const bar = document.createElement("nav");
  bar.className = "journey-bar";
  bar.setAttribute("aria-label", "故事路线");
  const inner = document.createElement("div");
  inner.className = "container journey-bar__inner";

  const where = document.createElement("p");
  where.className = "journey-bar__where";
  const chapter = document.createElement("span");
  chapter.className = "journey-bar__chapter";
  chapter.textContent = step.chapter === 0 ? "序章" : `第 ${step.chapter} 章`;
  const title = document.createElement("span");
  title.textContent = step.count > 1 ? `${step.chapterTitle} · ${step.index + 1}/${step.count} ${step.label}` : step.chapterTitle;
  where.append(chapter, title);

  const prev = JOURNEY_STEPS[index - 1];
  const next = JOURNEY_STEPS[index + 1];
  const nav = document.createElement("div");
  nav.className = "journey-bar__nav";
  if (prev) nav.append(Object.assign(document.createElement("a"), { className: "journey-bar__btn", href: siteHref(prev.page), textContent: "上一步", title: prev.label }));
  if (next) nav.append(Object.assign(document.createElement("a"), { className: "journey-bar__btn journey-bar__btn--next", href: siteHref(next.page), textContent: "下一步", title: next.label }));

  inner.append(where, createProgressTrack(index, visited), nav);
  bar.append(inner);
  document.querySelector(".site-header").after(bar);
}

// 正文末尾的章节过渡：大号下一步入口，终章改为回到序章
function renderJourneyEnd(index) {
  const main = document.getElementById("main");
  const section = document.createElement("nav");
  section.className = "journey-end";
  section.setAttribute("aria-label", "继续故事");
  const inner = document.createElement("div");
  inner.className = "journey-end__inner";
  const prev = JOURNEY_STEPS[index - 1];
  const next = JOURNEY_STEPS[index + 1];
  if (next) inner.append(createStepLink(next, "next"));
  else {
    const done = document.createElement("p");
    done.className = "journey-end__done";
    done.textContent = "这是故事的最后一章。可以回到序章重新出发，或在关于本站查看全部 14 页。";
    inner.append(done, createStepLink(JOURNEY_STEPS[0], "next"));
  }
  if (prev) inner.append(createStepLink(prev, "prev"));
  section.append(inner);
  main.append(section);
}

// 首页“继续探索”：读取上次所在的步骤，没有记录时保持“从序章开始”
function renderContinueLinks() {
  const state = readSiteState();
  const last = JOURNEY_STEPS.find((step) => step.page === state.lastStep);
  for (const link of document.querySelectorAll("[data-journey-continue]")) {
    if (!last || last.page === "index.html") continue;
    link.href = siteHref(last.page);
    link.textContent = `继续上次：${last.chapter === 0 ? "序章" : `第 ${last.chapter} 章`} ${last.label}`;
    link.hidden = false;
  }
  const visited = new Set(state.visited ?? []);
  for (const item of document.querySelectorAll("[data-journey-page]")) {
    item.classList.toggle("is-visited", visited.has(item.dataset.journeyPage));
  }
}

// 阅读位置：按页面高度比例保存；回到页面时提示可跳回，不自动跳动
function saveReadingPosition() {
  const max = document.documentElement.scrollHeight - innerHeight;
  if (max <= 0) return;
  const positions = readSiteState().positions ?? {};
  positions[PAGE_KEY] = Math.round((scrollY / max) * 1000) / 1000;
  writeSiteState({ positions });
}

function offerReadingPosition() {
  if (PAGE_KEY === "index.html" || location.hash) return;
  const ratio = readSiteState().positions?.[PAGE_KEY];
  if (!(ratio > 0.12 && ratio < 0.95)) return;
  const toast = document.createElement("div");
  toast.className = "resume-toast";
  toast.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = `上次读到约 ${Math.round(ratio * 100)}% 的位置`;
  const go = Object.assign(document.createElement("button"), { type: "button", className: "btn btn--small", textContent: "回到那里" });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "btn btn--small btn--ghost", textContent: "不用了" });
  function dismiss() {
    toast.remove();
  }
  function resume() {
    scrollTo({ top: ratio * (document.documentElement.scrollHeight - innerHeight) });
    dismiss();
  }
  go.addEventListener("click", resume);
  close.addEventListener("click", dismiss);
  toast.append(text, go, close);
  document.body.append(toast);
  setTimeout(dismiss, 12000);
}

let positionTimer = 0;
function handleScrollForPosition() {
  clearTimeout(positionTimer);
  positionTimer = setTimeout(saveReadingPosition, 400);
}

function initJourney() {
  const index = currentStepIndex();
  if (index >= 0) markVisited(index);
  // 首页自带章节目录，且首屏是整幅三维场景，不插入章节条
  if (index > 0) {
    renderJourneyBar(index);
    renderJourneyEnd(index);
  }
  renderContinueLinks();
  // 只在有脚本时才有用的入口（如全屏查看按钮），默认隐藏，脚本运行后再显示
  for (const el of document.querySelectorAll("[data-needs-js]")) el.hidden = false;
  offerReadingPosition();
  addEventListener("scroll", handleScrollForPosition, { passive: true });
  addEventListener("pagehide", saveReadingPosition);
}

initJourney();
