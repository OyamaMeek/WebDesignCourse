// 交互式航线图：拖动平移、缩放、拖动时间、选择探测器与行星、查看飞掠事件、比较两条航线
// 坐标：极坐标的角度是日心黄经，半径是到太阳的真实距离按平方根压缩（1 AU → 100 单位）
const SVG_NS = "http://www.w3.org/2000/svg";
const MAP_SCALE = 100;
const MAP_START = Date.parse("1977-08-20T00:00:00Z");
const MAP_END = Date.parse("2018-11-05T00:00:00Z");
const DISTANCE_RINGS = [1, 5, 10, 20, 30, 50, 100];
const MAP_PLANETS = ["earth", "jupiter", "saturn", "uranus", "neptune"];

const MISSION_EVENTS = [
  { id: "launch-v2", date: PROBES.v2.launch, probe: "v2", title: "旅行者 2 号发射", body: "两艘探测器中先出发的是 2 号，它走一条更慢、能继续飞往天王星和海王星的航线。" },
  { id: "launch-v1", date: PROBES.v1.launch, probe: "v1", title: "旅行者 1 号发射", body: "晚 16 天出发，但航线更快，先到达木星和土星。", link: "pages/earth-moon.html", linkText: "13 天后它回头拍下地月合影" },
  ...FLYBYS.map((f) => ({
    id: `${f.planet}-${f.probe}`, date: f.closest, probe: f.probe, planet: f.planet,
    title: `${PROBES[f.probe].name}飞越${f.planetName}`, body: f.clue, link: f.link, linkText: `读${f.planetName}详情`,
  })),
  { id: "pale-blue-dot", date: "1990-02-14", probe: "v1", title: "回望地球，拍下《暗淡蓝点》", body: "拍完这组“太阳系全家福”，1 号的相机永久关闭。", link: "pages/pale-blue-dot.html", linkText: "在原图里寻找地球" },
  { id: "heliopause-v1", date: PROBES.v1.heliopause.date, probe: "v1", title: "旅行者 1 号越过日球层顶", body: `距太阳约 ${PROBES.v1.heliopause.au} AU，进入星际空间。`, link: "pages/heliopause.html", linkText: "读星际边界的证据" },
  { id: "heliopause-v2", date: PROBES.v2.heliopause.date, probe: "v2", title: "旅行者 2 号越过日球层顶", body: `距太阳约 ${PROBES.v2.heliopause.au} AU，等离子体仪器测到太阳风骤降。`, link: "pages/heliopause.html", linkText: "读星际边界的证据" },
].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

const atlas = {
  root: document.getElementById("atlas"),
  svg: null,
  layers: {},
  tracks: { v1: buildProbeTrack("v1"), v2: buildProbeTrack("v2") },
  time: Date.parse("1989-08-25T00:00:00Z"),
  view: { cx: 0, cy: 0, half: 640 },
  event: null,
  pointers: new Map(),
  gesture: null,
  playing: false,
  lastFrame: 0,
};

function svgEl(tag, attrs = {}, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (parent) parent.append(el);
  return el;
}

function project(p) {
  const r = Math.hypot(p.x, p.y, p.z);
  const lon = Math.atan2(p.y, p.x);
  const rr = MAP_SCALE * Math.sqrt(r);
  return { x: rr * Math.cos(lon), y: -rr * Math.sin(lon) };
}

function formatDate(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
}

function toPath(points) {
  return points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
}

function trackPoints(probeKey, until) {
  const track = atlas.tracks[probeKey];
  const start = Date.parse(`${PROBES[probeKey].launch}T00:00:00Z`);
  const points = [];
  if (until < start) return points;
  const steps = 360;
  for (let i = 0; i <= steps; i++) points.push(project(probePosition(track, start + ((until - start) * i) / steps)));
  return points;
}

function buildStaticLayers() {
  const { svg } = atlas;
  const scene = svgEl("g", { class: "atlas__scene" }, svg);
  atlas.layers.scene = scene;
  const rings = svgEl("g", { class: "atlas__rings" }, scene);
  for (const au of DISTANCE_RINGS) {
    const r = MAP_SCALE * Math.sqrt(au);
    svgEl("circle", { cx: 0, cy: 0, r, class: "atlas__ring" }, rings);
    const label = svgEl("text", { x: 0, y: -r, class: "atlas__ring-label", "data-scale-label": "" }, rings);
    label.textContent = `${au} AU`;
  }
  const helio = MAP_SCALE * Math.sqrt(120);
  svgEl("circle", { cx: 0, cy: 0, r: helio, class: "atlas__heliopause" }, rings);
  const helioLabel = svgEl("text", { x: 0, y: helio, class: "atlas__ring-label atlas__ring-label--helio", "data-scale-label": "" }, rings);
  helioLabel.textContent = "日球层顶 约 120 AU";

  const orbits = svgEl("g", { class: "atlas__orbits" }, scene);
  for (const key of MAP_PLANETS) {
    svgEl("path", { d: `${toPath(orbitPoints(key, "1985-01-01").map(project))}Z`, class: "atlas__orbit", "data-orbit": key }, orbits);
  }
  svgEl("circle", { cx: 0, cy: 0, r: 6, class: "atlas__sun", "data-scale-dot": "6" }, scene);

  const routes = svgEl("g", { class: "atlas__routes" }, scene);
  for (const key of ["v1", "v2"]) {
    const group = svgEl("g", { class: `atlas__route atlas__route--${key}`, "data-route": key }, routes);
    svgEl("path", { d: toPath(trackPoints(key, MAP_END)), class: "atlas__route-future" }, group);
    atlas.layers[`${key}-past`] = svgEl("path", { class: "atlas__route-past" }, group);
  }

  const events = svgEl("g", { class: "atlas__events" }, scene);
  for (const event of MISSION_EVENTS) {
    const p = project(probePosition(atlas.tracks[event.probe], Date.parse(`${event.date}T00:00:00Z`)));
    const mark = svgEl("circle", { cx: p.x, cy: p.y, r: 7, class: `atlas__event atlas__event--${event.probe}`, "data-event": event.id, "data-scale-dot": "7" }, events);
    svgEl("title", {}, mark).textContent = `${event.date} ${event.title}`;
  }

  const bodies = svgEl("g", { class: "atlas__bodies" }, scene);
  for (const key of MAP_PLANETS) {
    const group = svgEl("g", { class: "atlas__planet", "data-planet-body": key }, bodies);
    svgEl("circle", { r: key === "earth" ? 4 : 6, fill: PLANETS[key].color, "data-scale-dot": key === "earth" ? "4" : "6" }, group);
    const label = svgEl("text", { class: "atlas__label", "data-scale-label": "", dx: 10, dy: 4 }, group);
    label.textContent = PLANETS[key].name;
    atlas.layers[`planet-${key}`] = group;
  }
  for (const key of ["v1", "v2"]) {
    const group = svgEl("g", { class: `atlas__probe atlas__probe--${key}` }, bodies);
    svgEl("path", { d: "M0 -7 L6 5 L-6 5 Z", "data-scale-shape": "" }, group);
    const label = svgEl("text", { class: "atlas__label atlas__label--probe", "data-scale-label": "", dx: 10, dy: -8 }, group);
    label.textContent = PROBES[key].short;
    atlas.layers[`probe-${key}`] = group;
  }
}

// 视图换算：一像素对应多少地图单位，用来让文字、圆点在任何缩放下保持相同屏幕大小
function unitsPerPixel() {
  const rect = atlas.svg.getBoundingClientRect();
  const minSide = Math.min(rect.width, rect.height) || 1;
  return (atlas.view.half * 2) / minSide;
}

function applyView() {
  const rect = atlas.svg.getBoundingClientRect();
  const { cx, cy, half } = atlas.view;
  const aspect = rect.width / (rect.height || 1);
  const w = aspect >= 1 ? half * 2 * aspect : half * 2;
  const h = aspect >= 1 ? half * 2 : (half * 2) / aspect;
  atlas.svg.setAttribute("viewBox", `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  const u = unitsPerPixel();
  atlas.svg.style.setProperty("--label-size", `${(window.innerWidth < 640 ? 13 : 12) * u}px`);
  for (const dot of atlas.svg.querySelectorAll("[data-scale-dot]")) dot.setAttribute("r", (Number(dot.dataset.scaleDot) * u * 0.75).toFixed(2));
  for (const shape of atlas.svg.querySelectorAll("[data-scale-shape]")) shape.setAttribute("transform", `scale(${(u * 0.9).toFixed(3)})`);
  for (const label of atlas.svg.querySelectorAll("[data-scale-label]")) {
    if (label.hasAttribute("dx")) {
      label.setAttribute("dx", (10 * u).toFixed(2));
      label.setAttribute("dy", (Number(label.closest(".atlas__probe") ? -8 : 4) * u).toFixed(2));
    }
  }
  document.getElementById("atlas-zoom").textContent = `视野半径约 ${Math.round((half / MAP_SCALE) ** 2)} AU`;
}

function updateBodies() {
  for (const key of MAP_PLANETS) {
    const p = project(planetPosition(key, atlas.time));
    atlas.layers[`planet-${key}`].setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  }
  for (const key of ["v1", "v2"]) {
    const start = Date.parse(`${PROBES[key].launch}T00:00:00Z`);
    const probe = atlas.layers[`probe-${key}`];
    probe.classList.toggle("is-before-launch", atlas.time < start);
    const p = project(probePosition(atlas.tracks[key], Math.max(atlas.time, start)));
    probe.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    atlas.layers[`${key}-past`].setAttribute("d", toPath(trackPoints(key, atlas.time)));
  }
  const slider = document.getElementById("atlas-time");
  slider.value = String(Math.round((atlas.time - MAP_START) / DAY_MS));
  document.getElementById("atlas-date").textContent = formatDate(atlas.time);
  const v1 = distanceAU(probePosition(atlas.tracks.v1, atlas.time));
  const v2 = distanceAU(probePosition(atlas.tracks.v2, atlas.time));
  document.getElementById("atlas-dist-v1").textContent = atlas.time < Date.parse(`${PROBES.v1.launch}T00:00:00Z`) ? "未发射" : `${v1.toFixed(1)} AU`;
  document.getElementById("atlas-dist-v2").textContent = `${v2.toFixed(1)} AU`;
  updateCompareCursor();
}

// 筛选状态由飞掠年表与航线图共用（flybys.js 中的 filterState）
function syncRouteMap() {
  if (!atlas.svg) return;
  for (const key of ["v1", "v2"]) {
    const hidden = filterState.probe !== "all" && filterState.probe !== key;
    atlas.svg.querySelector(`[data-route="${key}"]`).classList.toggle("is-dimmed", hidden);
    atlas.layers[`probe-${key}`].classList.toggle("is-dimmed", hidden);
  }
  for (const key of MAP_PLANETS) {
    atlas.layers[`planet-${key}`].classList.toggle("is-selected", filterState.planet === key);
  }
  for (const mark of atlas.svg.querySelectorAll("[data-event]")) {
    const event = MISSION_EVENTS.find((e) => e.id === mark.dataset.event);
    const dimmed = (filterState.probe !== "all" && event.probe !== filterState.probe)
      || (filterState.planet !== "all" && event.planet !== filterState.planet);
    mark.classList.toggle("is-dimmed", dimmed);
    mark.classList.toggle("is-selected", atlas.event === event.id);
  }
  for (const button of atlas.root.querySelectorAll("[data-event-button]")) {
    button.setAttribute("aria-pressed", String(button.dataset.eventButton === atlas.event));
  }
  for (const button of atlas.root.querySelectorAll("[data-atlas-probe]")) {
    button.setAttribute("aria-pressed", String(button.dataset.atlasProbe === filterState.probe));
  }
  renderAtlasInfo();
}

function renderAtlasInfo() {
  const title = document.getElementById("atlas-info-title");
  const body = document.getElementById("atlas-info-body");
  const links = document.getElementById("atlas-info-links");
  links.replaceChildren();
  const addLink = (href, text) => links.append(Object.assign(document.createElement("a"), { className: "link-more", href, textContent: text }));
  const event = MISSION_EVENTS.find((e) => e.id === atlas.event);
  if (event) {
    const r = distanceAU(probePosition(atlas.tracks[event.probe], Date.parse(`${event.date}T00:00:00Z`)));
    title.textContent = event.title;
    body.textContent = `${formatDate(Date.parse(`${event.date}T00:00:00Z`))}。${event.body} 此时距太阳约 ${r.toFixed(1)} AU（约 ${Math.round((r * AU_KM) / 1e8)} 亿千米）。`;
    if (event.link) addLink(event.link, event.linkText);
    if (event.planet) addLink(`letter.html?topic=${event.planet}&probe=${event.probe}`, "给这段航程写信");
    return;
  }
  if (filterState.planet !== "all") {
    const visits = FLYBYS.filter((f) => f.planet === filterState.planet);
    title.textContent = PLANETS[filterState.planet].name;
    body.textContent = visits.map((f) => `${f.label}，${PROBES[f.probe].name}：${f.clue}`).join("；") + "。";
    addLink(PLANETS[filterState.planet].page, `读${PLANETS[filterState.planet].name}详情`);
    return;
  }
  title.textContent = "选一个事件或一颗行星";
  body.textContent = "拖动时间看两艘探测器怎样飞离太阳。点行星、航线上的圆点，或右侧的事件，地图会跳到那一刻。";
}

function setTime(ms) {
  atlas.time = Math.min(Math.max(ms, MAP_START), MAP_END);
  updateBodies();
}

function selectEvent(id) {
  const event = MISSION_EVENTS.find((e) => e.id === id);
  if (!event) throw new Error(`没有这个事件：${id}`);
  atlas.event = id;
  stopPlaying();
  setTime(Date.parse(`${event.date}T00:00:00Z`));
  // 事件超出当前视野时，把视野放大到能看见它
  const p = project(probePosition(atlas.tracks[event.probe], atlas.time));
  const needed = Math.hypot(p.x, p.y) * 1.15;
  if (needed > atlas.view.half) Object.assign(atlas.view, { cx: 0, cy: 0, half: needed });
  applyView();
  syncRouteMap();
  window.playSoundCue?.("radio");
}

function selectPlanet(key) {
  atlas.event = null;
  setFlybyFilter(filterState.probe, filterState.planet === key ? "all" : key);
  const first = FLYBYS.find((f) => f.planet === key && (filterState.probe === "all" || f.probe === filterState.probe));
  if (filterState.planet === key && first) setTime(Date.parse(`${first.closest}T00:00:00Z`));
  window.playSoundCue?.("select");
}

function handleEventClick(event) {
  selectEvent(event.currentTarget.dataset.eventButton);
}

function handleAtlasProbe(event) {
  atlas.event = null;
  setFlybyFilter(event.currentTarget.dataset.atlasProbe, filterState.planet);
}

function handleSvgClick(event) {
  if (atlas.gesture?.moved) return;
  const planet = event.target.closest("[data-planet-body]");
  if (planet && planet.dataset.planetBody !== "earth") selectPlanet(planet.dataset.planetBody);
  const mark = event.target.closest("[data-event]");
  if (mark) selectEvent(mark.dataset.event);
}

function handleTimeInput(event) {
  stopPlaying();
  atlas.event = null;
  setTime(MAP_START + Number(event.currentTarget.value) * DAY_MS);
  syncRouteMap();
}

// 竖屏时标题压在地图上方，视野中心下移，让外行星和航线避开标题
function defaultView() {
  const rect = atlas.svg.getBoundingClientRect();
  return { cx: 0, cy: rect.height > rect.width ? 140 : 40, half: 640 };
}

function zoomAt(factor, clientX, clientY) {
  const rect = atlas.svg.getBoundingClientRect();
  const u = unitsPerPixel();
  const px = clientX ?? rect.left + rect.width / 2;
  const py = clientY ?? rect.top + rect.height / 2;
  const mx = atlas.view.cx + (px - rect.left - rect.width / 2) * u;
  const my = atlas.view.cy + (py - rect.top - rect.height / 2) * u;
  const half = Math.min(Math.max(atlas.view.half * factor, 40), 1500);
  const k = half / atlas.view.half;
  atlas.view = { cx: mx + (atlas.view.cx - mx) * k, cy: my + (atlas.view.cy - my) * k, half };
  applyView();
}

function handleZoomButton(event) {
  const action = event.currentTarget.dataset.atlasZoom;
  if (action === "in") zoomAt(1 / 1.4);
  else if (action === "out") zoomAt(1.4);
  else {
    atlas.view = defaultView();
    applyView();
  }
}

function handleWheel(event) {
  if (!(event.ctrlKey || event.metaKey)) {
    showHint();
    return;
  }
  event.preventDefault();
  zoomAt(Math.exp(event.deltaY * 0.002), event.clientX, event.clientY);
}

let hintTimer = 0;
function showHint() {
  const hint = document.getElementById("atlas-hint");
  hint.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { hint.hidden = true; }, 1600);
}

// 拖动平移；两指捏合缩放
function handlePointerDown(event) {
  atlas.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  atlas.gesture = { moved: false, view: { ...atlas.view }, start: [...atlas.pointers.values()].map((p) => ({ ...p })) };
}

function handlePointerMove(event) {
  if (!atlas.pointers.has(event.pointerId)) return;
  atlas.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const g = atlas.gesture;
  const now = [...atlas.pointers.values()];
  const u = (g.view.half * 2) / Math.min(atlas.svg.clientWidth, atlas.svg.clientHeight);
  if (now.length === 1 && g.start.length === 1) {
    const dx = now[0].x - g.start[0].x;
    const dy = now[0].y - g.start[0].y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    // 真正开始拖动后才捕获指针；单击仍然落在行星和事件圆点上
    if (!g.moved) atlas.svg.setPointerCapture(event.pointerId);
    g.moved = true;
    atlas.view = { ...g.view, cx: g.view.cx - dx * u, cy: g.view.cy - dy * u };
  } else if (now.length === 2 && g.start.length === 2) {
    g.moved = true;
    const d0 = Math.hypot(g.start[0].x - g.start[1].x, g.start[0].y - g.start[1].y);
    const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
    atlas.view = { ...g.view, half: Math.min(Math.max(g.view.half * (d0 / d1), 40), 1500) };
  }
  applyView();
}

function handlePointerUp(event) {
  atlas.pointers.delete(event.pointerId);
  // 抬起一根手指后重新记录起点，避免视图跳动
  if (atlas.pointers.size) atlas.gesture = { moved: true, view: { ...atlas.view }, start: [...atlas.pointers.values()].map((p) => ({ ...p })) };
}

// 播放：每秒约推进两年；减少动态时逐个事件跳转
function playStep(now) {
  if (!atlas.playing) return;
  const dt = atlas.lastFrame ? Math.min(now - atlas.lastFrame, 100) : 0;
  atlas.lastFrame = now;
  setTime(atlas.time + dt * 2 * 365.25 * DAY_MS / 1000);
  if (atlas.time >= MAP_END) stopPlaying();
  else requestAnimationFrame(playStep);
}

function stopPlaying() {
  atlas.playing = false;
  const button = document.getElementById("atlas-play");
  button.setAttribute("aria-pressed", "false");
  button.textContent = "播放航程";
}

function handlePlay() {
  if (atlas.playing) {
    stopPlaying();
    return;
  }
  atlas.event = null;
  syncRouteMap();
  if (atlas.time >= MAP_END - DAY_MS) setTime(MAP_START);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const next = MISSION_EVENTS.find((e) => Date.parse(`${e.date}T00:00:00Z`) > atlas.time + DAY_MS);
    selectEvent((next ?? MISSION_EVENTS[0]).id);
    return;
  }
  atlas.playing = true;
  atlas.lastFrame = 0;
  const button = document.getElementById("atlas-play");
  button.setAttribute("aria-pressed", "true");
  button.textContent = "暂停";
  requestAnimationFrame(playStep);
}

// 航线比较：两艘探测器到太阳的距离随时间变化（线性纵轴），竖线是当前时间
function buildCompareChart() {
  const chart = document.getElementById("atlas-compare");
  const W = 320, H = 150, L = 34, B = 22, T = 8, R = 8;
  const maxAU = 150;
  const x = (ms) => L + ((ms - MAP_START) / (MAP_END - MAP_START)) * (W - L - R);
  const y = (au) => H - B - (au / maxAU) * (H - B - T);
  chart.setAttribute("viewBox", `0 0 ${W} ${H}`);
  for (const au of [0, 50, 100, 150]) {
    svgEl("line", { x1: L, x2: W - R, y1: y(au), y2: y(au), class: "atlas-chart__grid" }, chart);
    svgEl("text", { x: L - 6, y: y(au) + 4, class: "atlas-chart__tick", "text-anchor": "end" }, chart).textContent = au;
  }
  for (const year of [1980, 1990, 2000, 2010]) {
    const xx = x(Date.UTC(year, 0, 1));
    svgEl("text", { x: xx, y: H - 6, class: "atlas-chart__tick", "text-anchor": "middle" }, chart).textContent = year;
  }
  for (const key of ["v1", "v2"]) {
    const start = Date.parse(`${PROBES[key].launch}T00:00:00Z`);
    const pts = [];
    for (let i = 0; i <= 200; i++) {
      const t = start + ((MAP_END - start) * i) / 200;
      pts.push({ x: x(t), y: y(distanceAU(probePosition(atlas.tracks[key], t))) });
    }
    svgEl("path", { d: toPath(pts), class: `atlas-chart__line atlas-chart__line--${key}` }, chart);
  }
  atlas.layers.cursor = svgEl("line", { y1: T, y2: H - B, class: "atlas-chart__cursor" }, chart);
  atlas.layers.cursorX = x;
}

function updateCompareCursor() {
  if (!atlas.layers.cursor) return;
  const xx = atlas.layers.cursorX(atlas.time);
  atlas.layers.cursor.setAttribute("x1", xx);
  atlas.layers.cursor.setAttribute("x2", xx);
}

function buildEventList() {
  const list = document.getElementById("atlas-events");
  for (const event of MISSION_EVENTS) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = `atlas-event atlas-event--${event.probe}`;
    button.dataset.eventButton = event.id;
    button.setAttribute("aria-pressed", "false");
    const time = document.createElement("time");
    time.dateTime = event.date;
    time.textContent = event.date.slice(0, 7).replace("-", ".");
    const label = document.createElement("span");
    label.textContent = event.title;
    button.append(time, label);
    button.addEventListener("click", handleEventClick);
    item.append(button);
    list.append(item);
  }
}

function initRouteMap() {
  if (!atlas.root) return;
  atlas.svg = document.getElementById("atlas-svg");
  buildStaticLayers();
  buildEventList();
  buildCompareChart();
  const slider = document.getElementById("atlas-time");
  slider.max = String(Math.round((MAP_END - MAP_START) / DAY_MS));
  slider.addEventListener("input", handleTimeInput);
  document.getElementById("atlas-play").addEventListener("click", handlePlay);
  for (const button of atlas.root.querySelectorAll("[data-atlas-zoom]")) button.addEventListener("click", handleZoomButton);
  for (const button of atlas.root.querySelectorAll("[data-atlas-probe]")) button.addEventListener("click", handleAtlasProbe);
  atlas.svg.addEventListener("click", handleSvgClick);
  atlas.svg.addEventListener("wheel", handleWheel, { passive: false });
  atlas.svg.addEventListener("pointerdown", handlePointerDown);
  atlas.svg.addEventListener("pointermove", handlePointerMove);
  atlas.svg.addEventListener("pointerup", handlePointerUp);
  atlas.svg.addEventListener("pointercancel", handlePointerUp);
  new ResizeObserver(applyView).observe(atlas.svg);
  atlas.root.hidden = false;
  atlas.view = defaultView();
  if (filterState.planet !== "all") {
    const first = FLYBYS.find((f) => f.planet === filterState.planet);
    atlas.time = Date.parse(`${first.closest}T00:00:00Z`);
  }
  applyView();
  updateBodies();
  syncRouteMap();
}

initRouteMap();
