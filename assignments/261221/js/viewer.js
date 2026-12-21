// 沉浸式影像查看器：全屏、缩放、平移、上一张/下一张、键盘操作与完整资料
// 页面上任何带 data-view="影像编号" 的按钮都能打开它；列表默认是 PHOTOS 中当前可见的照片
const viewer = {
  dialog: null,
  list: [],
  index: 0,
  fit: 1,
  zoom: 1,
  x: 0,
  y: 0,
  pointers: new Map(),
  gesture: null,
  opener: null,
};

const VIEWER_MAX_ZOOM = 8;

function createViewerButton(label, action, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "viewer__button";
  button.dataset.viewerAction = action;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = text;
  return button;
}

function buildViewer() {
  const dialog = document.createElement("dialog");
  dialog.className = "viewer";
  dialog.setAttribute("aria-labelledby", "viewer-title");

  const stage = document.createElement("div");
  stage.className = "viewer__stage";
  const img = document.createElement("img");
  img.className = "viewer__img";
  img.alt = "";
  img.draggable = false;
  const status = document.createElement("p");
  status.className = "viewer__status";
  status.setAttribute("role", "status");
  stage.append(img, status);

  const bar = document.createElement("div");
  bar.className = "viewer__bar";
  const counter = document.createElement("p");
  counter.className = "viewer__counter";
  const zoomLevel = document.createElement("output");
  zoomLevel.className = "viewer__zoom";
  const tools = document.createElement("div");
  tools.className = "viewer__tools";
  tools.append(
    createViewerButton("缩小（-）", "zoom-out", "－"),
    zoomLevel,
    createViewerButton("放大（+）", "zoom-in", "＋"),
    createViewerButton("适应窗口（0）", "fit", "适应"),
    createViewerButton("照片资料（I）", "info", "资料"),
    createViewerButton("全屏（F）", "fullscreen", "全屏"),
    createViewerButton("关闭（Esc）", "close", "关闭"),
  );
  tools.querySelector('[data-viewer-action="info"]').setAttribute("aria-pressed", "true");
  bar.append(counter, tools);

  const prev = createViewerButton("上一张（←）", "prev", "‹");
  prev.classList.add("viewer__nav", "viewer__nav--prev");
  const next = createViewerButton("下一张（→）", "next", "›");
  next.classList.add("viewer__nav", "viewer__nav--next");

  const info = document.createElement("aside");
  info.className = "viewer__info";
  info.innerHTML = `
    <p class="viewer__year" aria-hidden="true"></p>
    <h2 id="viewer-title"></h2>
    <p class="viewer__note"></p>
    <dl class="viewer__meta"></dl>
    <p class="viewer__links"></p>
    <p class="viewer__keys">键盘：← → 切换，+ − 缩放，0 复原，I 资料，F 全屏，Esc 关闭。拖动平移，双击放大。</p>`;

  dialog.append(stage, bar, prev, next, info);
  document.body.append(dialog);

  dialog.addEventListener("click", handleViewerClick);
  dialog.addEventListener("keydown", handleViewerKey);
  dialog.addEventListener("close", handleViewerClose);
  stage.addEventListener("wheel", handleViewerWheel, { passive: false });
  stage.addEventListener("pointerdown", handleViewerPointerDown);
  stage.addEventListener("pointermove", handleViewerPointerMove);
  stage.addEventListener("pointerup", handleViewerPointerUp);
  stage.addEventListener("pointercancel", handleViewerPointerUp);
  stage.addEventListener("dblclick", handleViewerDoubleClick);
  img.addEventListener("load", handleViewerImageLoad);
  img.addEventListener("error", handleViewerImageError);
  new ResizeObserver(() => { if (dialog.open) layoutViewerImage(false); }).observe(stage);
  viewer.dialog = dialog;
}

const viewerPart = (selector) => viewer.dialog.querySelector(selector);

function openViewer(id, list = PHOTOS, opener = document.activeElement) {
  if (!viewer.dialog) buildViewer();
  const index = list.findIndex((photo) => photo.id === id);
  if (index < 0) throw new Error(`查看器没有这张照片：${id}`);
  viewer.list = list;
  viewer.opener = opener;
  viewer.dialog.showModal();
  document.documentElement.classList.add("has-viewer");
  showViewerPhoto(index);
  window.playSoundCue?.("select");
}

function showViewerPhoto(index) {
  const count = viewer.list.length;
  viewer.index = (index + count) % count;
  const photo = viewer.list[viewer.index];
  const img = viewerPart(".viewer__img");
  viewer.dialog.classList.add("is-loading");
  viewer.dialog.classList.remove("is-error");
  viewerPart(".viewer__status").textContent = "正在载入原图…";
  img.alt = photo.alt;
  img.src = siteHref(photo.file);

  viewerPart(".viewer__counter").textContent = `${viewer.index + 1} / ${count}`;
  viewerPart(".viewer__year").textContent = photo.date.slice(0, 4);
  viewerPart("#viewer-title").textContent = photo.subject;
  viewerPart(".viewer__note").textContent = photo.note;
  const meta = viewerPart(".viewer__meta");
  meta.replaceChildren();
  const rows = [
    ["拍摄日期", photo.date],
    ["拍摄者", PROBES[photo.probe].name],
    ["拍摄位置", photo.distance],
    ["处理方式", photo.process],
    ["原图尺寸", `${photo.width} × ${photo.height} 像素`],
    ["图片来源", photo.credit],
  ];
  for (const [term, value] of rows) {
    const row = document.createElement("div");
    row.append(Object.assign(document.createElement("dt"), { textContent: term }), Object.assign(document.createElement("dd"), { textContent: value }));
    meta.append(row);
  }
  const links = viewerPart(".viewer__links");
  links.replaceChildren(
    Object.assign(document.createElement("a"), { href: siteHref(photo.page), textContent: `读解读：${photo.pageTitle}`, className: "link-more" }),
    Object.assign(document.createElement("a"), { href: photo.url, textContent: `NASA 资料页 ${photo.id}`, target: "_blank", rel: "noopener noreferrer", className: "link-more" }),
  );
  const single = count < 2;
  viewerPart(".viewer__nav--prev").hidden = single;
  viewerPart(".viewer__nav--next").hidden = single;
  if (img.complete && img.naturalWidth) handleViewerImageLoad();
}

function handleViewerImageLoad() {
  viewer.dialog.classList.remove("is-loading");
  viewerPart(".viewer__status").textContent = "";
  layoutViewerImage(true);
}

function handleViewerImageError() {
  viewer.dialog.classList.remove("is-loading");
  viewer.dialog.classList.add("is-error");
  viewerPart(".viewer__status").textContent = `原图没有找到（${viewer.list[viewer.index].file}）。请确认 images 文件夹和网页一起保存。`;
}

// 适应窗口时的尺寸作为 1 倍；放大倍数相对这个尺寸计算
function layoutViewerImage(reset) {
  const photo = viewer.list[viewer.index];
  const stage = viewerPart(".viewer__stage").getBoundingClientRect();
  viewer.fit = Math.min(stage.width / photo.width, stage.height / photo.height);
  const img = viewerPart(".viewer__img");
  img.style.width = `${photo.width * viewer.fit}px`;
  img.style.height = `${photo.height * viewer.fit}px`;
  if (reset) Object.assign(viewer, { zoom: 1, x: 0, y: 0 });
  applyViewerTransform();
}

function maxViewerZoom() {
  // 至少能放大到原图一个像素占四个屏幕像素，方便看清暗淡蓝点这样的小细节
  return Math.max(VIEWER_MAX_ZOOM, 4 / viewer.fit);
}

function clampViewerPan() {
  const stage = viewerPart(".viewer__stage").getBoundingClientRect();
  const photo = viewer.list[viewer.index];
  const w = photo.width * viewer.fit * viewer.zoom;
  const h = photo.height * viewer.fit * viewer.zoom;
  const limitX = Math.max(0, (w - stage.width) / 2);
  const limitY = Math.max(0, (h - stage.height) / 2);
  viewer.x = Math.min(Math.max(viewer.x, -limitX), limitX);
  viewer.y = Math.min(Math.max(viewer.y, -limitY), limitY);
}

function applyViewerTransform() {
  clampViewerPan();
  const img = viewerPart(".viewer__img");
  img.style.transform = `translate(-50%, -50%) translate(${viewer.x}px, ${viewer.y}px) scale(${viewer.zoom})`;
  const native = viewer.zoom * viewer.fit;
  viewerPart(".viewer__zoom").textContent = `${Math.round(native * 100)}%`;
  viewer.dialog.classList.toggle("is-zoomed", viewer.zoom > 1.001);
}

// 以屏幕上的一点为中心缩放：这一点下的照片内容保持不动
function zoomViewer(factor, clientX, clientY) {
  const stage = viewerPart(".viewer__stage").getBoundingClientRect();
  const px = (clientX ?? stage.left + stage.width / 2) - (stage.left + stage.width / 2);
  const py = (clientY ?? stage.top + stage.height / 2) - (stage.top + stage.height / 2);
  const zoom = Math.min(Math.max(viewer.zoom * factor, 1), maxViewerZoom());
  const k = zoom / viewer.zoom;
  viewer.x = px - (px - viewer.x) * k;
  viewer.y = py - (py - viewer.y) * k;
  viewer.zoom = zoom;
  applyViewerTransform();
}

function toggleViewerInfo() {
  const shown = viewer.dialog.classList.toggle("is-info-hidden") === false;
  viewerPart('[data-viewer-action="info"]').setAttribute("aria-pressed", String(shown));
}

function toggleViewerFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else viewer.dialog.requestFullscreen?.().catch(() => {});
}

function handleViewerClick(event) {
  const button = event.target.closest("[data-viewer-action]");
  if (!button) return;
  const action = button.dataset.viewerAction;
  if (action === "prev") showViewerPhoto(viewer.index - 1);
  else if (action === "next") showViewerPhoto(viewer.index + 1);
  else if (action === "zoom-in") zoomViewer(1.6);
  else if (action === "zoom-out") zoomViewer(1 / 1.6);
  else if (action === "fit") layoutViewerImage(true);
  else if (action === "info") toggleViewerInfo();
  else if (action === "fullscreen") toggleViewerFullscreen();
  else if (action === "close") viewer.dialog.close();
}

function handleViewerKey(event) {
  if (event.target.closest("a")) return;
  const key = event.key;
  if (key === "ArrowLeft") showViewerPhoto(viewer.index - 1);
  else if (key === "ArrowRight") showViewerPhoto(viewer.index + 1);
  else if (key === "+" || key === "=") zoomViewer(1.6);
  else if (key === "-" || key === "_") zoomViewer(1 / 1.6);
  else if (key === "0") layoutViewerImage(true);
  else if (key === "i" || key === "I") toggleViewerInfo();
  else if (key === "f" || key === "F") toggleViewerFullscreen();
  else return;
  event.preventDefault();
}

function handleViewerClose() {
  if (document.fullscreenElement) document.exitFullscreen();
  document.documentElement.classList.remove("has-viewer");
  viewer.pointers.clear();
  viewer.opener?.focus?.();
}

function handleViewerWheel(event) {
  event.preventDefault();
  zoomViewer(Math.exp(-event.deltaY * 0.0018), event.clientX, event.clientY);
}

function handleViewerDoubleClick(event) {
  if (viewer.zoom > 1.001) layoutViewerImage(true);
  else zoomViewer(2.5, event.clientX, event.clientY);
}

function handleViewerPointerDown(event) {
  viewer.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  event.currentTarget.setPointerCapture(event.pointerId);
  viewer.gesture = { x: viewer.x, y: viewer.y, zoom: viewer.zoom, start: [...viewer.pointers.values()].map((p) => ({ ...p })) };
}

function handleViewerPointerMove(event) {
  if (!viewer.pointers.has(event.pointerId)) return;
  viewer.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const g = viewer.gesture;
  const now = [...viewer.pointers.values()];
  if (now.length === 1 && g.start.length === 1) {
    viewer.x = g.x + now[0].x - g.start[0].x;
    viewer.y = g.y + now[0].y - g.start[0].y;
    applyViewerTransform();
  } else if (now.length === 2 && g.start.length === 2) {
    const d0 = Math.hypot(g.start[0].x - g.start[1].x, g.start[0].y - g.start[1].y);
    const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
    const cx = (now[0].x + now[1].x) / 2;
    const cy = (now[0].y + now[1].y) / 2;
    zoomViewer((g.zoom * (d1 / d0)) / viewer.zoom, cx, cy);
  }
}

function handleViewerPointerUp(event) {
  viewer.pointers.delete(event.pointerId);
  viewer.gesture = { x: viewer.x, y: viewer.y, zoom: viewer.zoom, start: [...viewer.pointers.values()].map((p) => ({ ...p })) };
}

function handleViewTrigger(event) {
  const trigger = event.target.closest("[data-view]");
  if (!trigger) return;
  event.preventDefault();
  const scope = trigger.closest("[data-view-scope]");
  const ids = scope ? [...scope.querySelectorAll("[data-view]")].map((el) => el.dataset.view) : null;
  const list = ids ? PHOTOS.filter((photo) => ids.includes(photo.id)) : PHOTOS;
  openViewer(trigger.dataset.view, list, trigger);
}

document.addEventListener("click", handleViewTrigger);
