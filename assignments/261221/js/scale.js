// 宇宙尺度：真实比例的光之尺（可缩放尺子长度、按真实光速前进的光点）与对数刻度总览
// 光速与 signals.js 的计算器一致，取 300,000 千米/秒
const AU_IN_KM = 149597870.7;

// 以地球为起点的距离：都是真实数值（月球取平均距离，照片取拍摄时的估计）
const EARTH_MARKS = [
  { id: "moon", name: "月球", km: 384400, note: "平均距离" },
  { id: "photo-1977", name: "1977 年回望地月", km: 11660000, note: "拍摄时距地球" },
  { id: "photo-1990", name: "1990 年《暗淡蓝点》", km: 6000000000, note: "拍摄时距地球" },
  { id: "heliopause-v1", name: "1 号越过日球层顶", km: PROBES.v1.heliopause.au * AU_IN_KM, from: "距太阳", note: "2012 年；此时地球与太阳的距离不到它的百分之一" },
];

// 以太阳为起点的行星平均距离（NASA 行星资料表中的半长轴）
const SUN_MARKS = [
  { id: "earth", name: "地球", km: 1 * AU_IN_KM },
  { id: "jupiter", name: "木星", km: 5.2 * AU_IN_KM },
  { id: "saturn", name: "土星", km: 9.58 * AU_IN_KM },
  { id: "uranus", name: "天王星", km: 19.19 * AU_IN_KM },
  { id: "neptune", name: "海王星", km: 30.07 * AU_IN_KM },
];

const scaleState = {
  spanKm: 500000,
  photonStart: 0,
  photonKm: 0,
  running: false,
};

function formatKm(km) {
  if (km >= 1e8) return `${(km / 1e8).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 亿千米`;
  if (km >= 1e4) return `${(km / 1e4).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 万千米`;
  return `${Math.round(km).toLocaleString("zh-CN")} 千米`;
}

function formatLightTime(seconds) {
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 0)} 秒`;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h} 小时 ${m} 分`;
  return `${m} 分 ${s} 秒`;
}

const lightSeconds = (km) => km / LIGHT_SPEED_KM_S;

// 真实比例尺：尺子左端是地球，右端是当前尺子长度；超出右端的标记收进“更远处”提示
function renderTrueScale() {
  const svg = document.getElementById("scale-svg");
  const width = svg.clientWidth || 800;
  svg.setAttribute("viewBox", `0 0 ${width} 120`);
  svg.replaceChildren();
  const ns = "http://www.w3.org/2000/svg";
  const add = (tag, attrs, parent = svg) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  };
  const left = 24;
  const right = width - 24;
  const x = (km) => left + (km / scaleState.spanKm) * (right - left);
  add("line", { x1: left, x2: right, y1: 70, y2: 70, class: "scale__axis" });
  add("circle", { cx: left, cy: 70, r: 5, class: "scale__earth" });
  add("text", { x: left, y: 98, class: "scale__tick-label" }).textContent = "地球";

  let lastX = -Infinity;
  for (const mark of EARTH_MARKS) {
    if (mark.km > scaleState.spanKm) continue;
    const mx = x(mark.km);
    add("line", { x1: mx, x2: mx, y1: 58, y2: 82, class: "scale__tick" });
    // 两个标记挤在同一处时，只画刻度，文字交给列表
    if (mx - lastX > 90 && mx - left > 40) {
      add("text", { x: mx, y: 48, class: "scale__mark-label", "text-anchor": mx > right - 60 ? "end" : "middle" }).textContent = mark.name;
      lastX = mx;
    }
  }
  if (scaleState.photonKm > 0) {
    const px = Math.min(x(scaleState.photonKm), right);
    add("line", { x1: left, x2: px, y1: 70, y2: 70, class: "scale__beam" });
    add("circle", { cx: px, cy: 70, r: 4, class: "scale__photon" });
  }

  const beyond = EARTH_MARKS.find((mark) => mark.km > scaleState.spanKm);
  document.getElementById("scale-beyond").textContent = beyond
    ? `再往右：${beyond.name}在 ${formatKm(beyond.km)} 外，是这把尺子长度的 ${Math.round(beyond.km / scaleState.spanKm).toLocaleString("zh-CN")} 倍。`
    : "四个标记都已经在尺子上。";
  document.getElementById("scale-span").value = formatKm(scaleState.spanKm);
  const kmPerPixel = scaleState.spanKm / (right - left);
  document.getElementById("scale-pixel").textContent = `这把尺上，1 个屏幕像素约等于 ${formatKm(kmPerPixel)}。`;
}

function handleZoomInput(event) {
  scaleState.spanKm = 10 ** Number(event.currentTarget.value);
  renderTrueScale();
}

// 光点按真实光速前进：经过的时间 × 光速，就是它离开地球的距离
function photonFrame(now) {
  if (!scaleState.running) return;
  const seconds = (now - scaleState.photonStart) / 1000;
  scaleState.photonKm = seconds * LIGHT_SPEED_KM_S;
  document.getElementById("scale-clock").value = formatLightTime(seconds);
  const passed = EARTH_MARKS.filter((mark) => mark.km <= scaleState.photonKm);
  const next = EARTH_MARKS.find((mark) => mark.km > scaleState.photonKm);
  const status = document.getElementById("scale-photon-status");
  const passedText = passed.length ? `已经越过${passed.at(-1).name}。` : "";
  const nextText = next ? `到${next.name}还要 ${formatLightTime(lightSeconds(next.km) - seconds)}。` : "";
  const text = `${passedText}${nextText}`;
  if (status.textContent !== text) status.textContent = text;
  renderTrueScale();
  requestAnimationFrame(photonFrame);
}

function handleLaunch(event) {
  const button = event.currentTarget;
  if (scaleState.running) {
    scaleState.running = false;
    button.textContent = "从地球发出一束光";
    button.setAttribute("aria-pressed", "false");
    return;
  }
  scaleState.running = true;
  scaleState.photonStart = performance.now();
  scaleState.photonKm = 0;
  button.textContent = "停下这束光";
  button.setAttribute("aria-pressed", "true");
  window.playSoundCue?.("radio");
  requestAnimationFrame(photonFrame);
}

// 对数刻度总览：每一大格距离乘以 10；这是示意比例，用来把相差百万倍的距离放进同一屏
function renderLogScale() {
  const list = document.getElementById("scale-list");
  const rows = [
    ...EARTH_MARKS.map((m) => ({ from: "距地球", ...m })),
    ...SUN_MARKS.map((m) => ({ ...m, from: "距太阳（平均）", note: "" })),
  ].sort((a, b) => a.km - b.km);
  const min = 5;
  const max = 11;
  for (const row of rows) {
    const item = document.createElement("li");
    item.className = "scale-log__item";
    const position = ((Math.log10(row.km) - min) / (max - min)) * 100;
    item.style.setProperty("--pos", `${position.toFixed(2)}%`);
    const name = document.createElement("span");
    name.className = "scale-log__name";
    name.textContent = row.name;
    const detail = document.createElement("span");
    detail.className = "scale-log__detail";
    detail.textContent = `${row.from} ${formatKm(row.km)}，光要走 ${formatLightTime(lightSeconds(row.km))}${row.note ? `（${row.note}）` : ""}`;
    item.append(name, detail);
    list.append(item);
  }
}

function initScale() {
  const root = document.getElementById("scale");
  if (!root) return;
  const zoom = document.getElementById("scale-zoom");
  zoom.addEventListener("input", handleZoomInput);
  scaleState.spanKm = 10 ** Number(zoom.value);
  document.getElementById("scale-launch").addEventListener("click", handleLaunch);
  renderLogScale();
  new ResizeObserver(renderTrueScale).observe(document.getElementById("scale-svg"));
  renderTrueScale();
  root.classList.add("is-ready");
}

initScale();
