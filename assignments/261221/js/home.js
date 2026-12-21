// 交互 01：两次回望的年份切换。按时间顺序 1977 在前、1990 在后；所选年份写入跨页状态，信号页据此预选情景
const LOOKBACKS = {
  1990: {
    eyebrow: "1990 年 2 月 14 日 · 回望地球",
    title: "你能找到地球吗？",
    lead: "飞掠土星近十年后，旅行者 1 号转过相机，拍下了它最后一组照片。下面是其中最著名的一张。",
    src: "images/pale-blue-dot.jpg",
    width: 5230,
    height: 5175,
    alt: "《暗淡蓝点》2020 年重制版：黑色背景上几道散射光带，地球是画面中心略偏右、光带里的一个淡蓝色小点",
    caption: "《暗淡蓝点》2020 年重制版。光带是阳光在相机光学系统里的散射，地球就在中心略偏右的那条光带里。",
    credit: "图：NASA/JPL-Caltech · PIA23645",
    datetime: "1990-02-14",
    date: "1990 年 2 月 14 日",
    bignum: "60",
    bigunit: "亿千米",
    distance: "约 60 亿千米",
    delay: "约 5 小时 33 分 20 秒",
    sourceId: "PIA23645",
    sourceUrl: "https://science.nasa.gov/resource/voyager-pale-blue-dot-download/",
    text: "在这个距离上，地球在相机里不到一个像素。照片里那个淡蓝色的点，就是当时地球上所有人所在的地方。",
    link: "pages/pale-blue-dot.html",
    linkText: "在原图里寻找地球",
  },
  1977: {
    eyebrow: "1977 年 9 月 18 日 · 刚出发不久",
    title: "地球和月球第一次同框",
    lead: "发射 13 天后，旅行者 1 号第一次回头。十二年多以后，它会在 60 亿千米外再回望一次，这是两次回望中的第一次。",
    src: "images/earth-moon.jpg",
    width: 565,
    height: 790,
    alt: "1977 年地月合影：黑色背景下方是弯月形的地球，上方远处是更小、更暗的弯月形月球",
    caption: "地球与月球的弯月形合影。地球比月球亮得多，处理时把月球的亮度提高到原来的三倍，两者才能同时看清。",
    credit: "图：NASA/JPL · PIA00013",
    datetime: "1977-09-18",
    date: "1977 年 9 月 18 日",
    bignum: "1166",
    bigunit: "万千米",
    distance: "约 1166 万千米",
    delay: "约 39 秒",
    sourceId: "PIA00013",
    sourceUrl: "https://science.nasa.gov/photojournal/crescent-earth-and-moon/",
    text: "这是航天器第一次把地球和月球拍进同一张照片。此时旅行者 1 号发射还不到两周，地球仍然清楚可辨。",
    link: "pages/earth-moon.html",
    linkText: "读懂这张照片",
  },
};

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function showLookback(year) {
  const item = LOOKBACKS[year];
  if (!item) throw new Error(`没有 ${year} 年的回望资料`);

  const img = document.getElementById("lookback-img");
  img.src = item.src;
  img.width = item.width;
  img.height = item.height;
  img.alt = item.alt;
  setText("lookback-eyebrow", item.eyebrow);
  setText("lookback-title", item.title);
  setText("lookback-lead", item.lead);
  setText("lookback-caption-text", item.caption);
  setText("lookback-credit", item.credit);
  const date = document.getElementById("lookback-date");
  date.dateTime = item.datetime;
  date.textContent = item.date;
  setText("lookback-bignum", item.bignum);
  setText("lookback-bigunit", item.bigunit);
  setText("lookback-distance", item.distance);
  setText("lookback-delay", item.delay);
  const source = document.getElementById("lookback-source");
  source.href = item.sourceUrl;
  source.textContent = item.sourceId;
  setText("lookback-text", item.text);
  const link = document.getElementById("lookback-link");
  link.href = item.link;
  link.textContent = item.linkText;
  document.getElementById("lookback-signal").href = `signals.html?scene=${year}`;
  document.getElementById("lookback").dataset.year = String(year);

  for (const button of document.querySelectorAll("[data-year]")) {
    button.setAttribute("aria-pressed", String(button.dataset.year === String(year)));
  }
}

function handleYearClick(event) {
  const year = event.currentTarget.dataset.year;
  showLookback(year);
  writeSiteState({ year });
}

function focusLookbackTitle() {
  // 等浏览器完成锚点跳转后再移交焦点，避免焦点与滚动位置不一致
  requestAnimationFrame(() => document.getElementById("lookback-title").focus({ preventScroll: true }));
}

for (const button of document.querySelectorAll("[data-year]")) {
  button.addEventListener("click", handleYearClick);
}
for (const link of document.querySelectorAll('a[href="#lookback"]')) {
  link.addEventListener("click", focusLookbackTitle);
}

// 从地址参数或上次的选择恢复年份；默认 1990
const initialYear = readSiteParam("year") ?? readSiteState().year;
if (initialYear && initialYear !== "1990" && Object.hasOwn(LOOKBACKS, initialYear)) showLookback(initialYear);
