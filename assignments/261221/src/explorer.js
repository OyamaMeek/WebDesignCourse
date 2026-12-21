import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  MathUtils,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadVoyager, createEnvironment, createStars } from "./assets.js";

// 三维拆解：部件位置取自 NASA 模型自身坐标（单位约为米，碟形天线直径约 3.7）。
// target 是镜头注视点，view 是镜头相对注视点的方向与距离
const PARTS = {
  hga: { target: [0, 1.7, 0], view: [4.5, 5, 4.5] },
  scan: { target: [0.15, 0.4, -3.7], view: [3.4, 1.6, -3.2] },
  particles: { target: [0.08, 1.1, -2.4], view: [2.6, 2.8, -1.2] },
  rtg: { target: [0.1, 0, 3.8], view: [3.2, 2.2, 2.6] },
  mag: { target: [0, 4.5, 6.5], view: [10, 3, -6] },
  pws: { target: [2.0, -1.0, 2.1], view: [4, -1.4, 3.2] },
  record: { target: [0.95, -0.03, 0.01], view: [4.6, 0.9, 0.8] },
  bus: { target: [0, -0.4, 0], view: [-3.6, -1.2, -3.2] },
};
const OVERVIEW = { target: [0, 2.6, 2.8], view: [12, 6.5, -11] };
const SUN_DIR = new Vector3(0.55, 0.6, -0.6).normalize();
const FLIGHT_SECONDS = 1.1;

const root = document.getElementById("explorer");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const coarsePointer = window.matchMedia("(pointer: coarse)");

const state = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  model: null,
  selected: null,
  tween: null,
  visible: false,
  running: false,
  lastTime: 0,
  immersive: false,
  markers: new Map(),
};

const canvas = root.querySelector(".explorer__canvas");
const hotspotLayer = root.querySelector(".explorer__hotspots");
const status = root.querySelector(".explorer__status");
const info = root.querySelector(".explorer__info");
const partButtons = [...root.querySelectorAll("[data-part]")];
const immersiveButton = root.querySelector('[data-explorer="immersive"]');
const raycaster = new Raycaster();

function showStatus(text) {
  status.textContent = text;
  status.hidden = !text;
}

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function viewFor(key) {
  const part = key ? PARTS[key] : OVERVIEW;
  const target = new Vector3(...part.target);
  return { target, position: target.clone().add(new Vector3(...part.view)) };
}

// 镜头沿直线与注视点同时过渡；减少动态时直接切换
function flyTo(key) {
  if (!state.camera) return;
  const to = viewFor(key);
  if (reducedMotion.matches) {
    state.camera.position.copy(to.position);
    state.controls.target.copy(to.target);
    state.controls.update();
    requestFrame();
    return;
  }
  state.tween = {
    fromPos: state.camera.position.clone(),
    fromTarget: state.controls.target.clone(),
    to,
    elapsed: 0,
  };
  requestFrame();
}

function describe(key) {
  const item = root.querySelector(`.explorer__part[data-part-item="${key}"]`);
  const heading = info.querySelector(".explorer__info-title");
  const body = info.querySelector(".explorer__info-body");
  heading.textContent = item.querySelector("[data-part]").textContent;
  body.replaceChildren(...[...item.querySelector(".explorer__desc").children].map((node) => node.cloneNode(true)));
  info.hidden = false;
}

function selectPart(key) {
  if (key && !Object.hasOwn(PARTS, key)) throw new Error(`没有这个部件：${key}`);
  state.selected = key;
  for (const button of partButtons) button.setAttribute("aria-pressed", String(button.dataset.part === key));
  for (const [name, marker] of state.markers) marker.classList.toggle("is-selected", name === key);
  if (key) describe(key);
  else info.hidden = true;
  root.classList.toggle("has-selection", Boolean(key));
  if (state.controls) state.controls.autoRotate = state.immersive && !key && !reducedMotion.matches;
  flyTo(key);
  window.playSoundCue?.("select");
}

function handlePartClick(event) {
  const key = event.currentTarget.dataset.part;
  selectPart(state.selected === key ? null : key);
}

function handleReset() {
  state.controls?.reset();
  selectPart(null);
}

function setImmersive(on) {
  state.immersive = on;
  root.classList.toggle("is-immersive", on);
  immersiveButton.setAttribute("aria-pressed", String(on));
  immersiveButton.textContent = on ? "退出沉浸观赏" : "沉浸观赏";
  if (state.controls) {
    state.controls.autoRotate = on && !reducedMotion.matches && !state.selected;
    setControlsEnabled(on || !coarsePointer.matches);
  }
  document.body.classList.toggle("has-immersive", on);
  resize();
}

// 触屏在普通浏览时不旋转模型，手指上下滑动仍然滚动页面；进入沉浸模式后才接管手势
function setControlsEnabled(enabled) {
  state.controls.enabled = enabled;
  canvas.style.touchAction = enabled ? "none" : "pan-y";
}

async function handleImmersive() {
  if (state.immersive) {
    if (document.fullscreenElement) await document.exitFullscreen();
    setImmersive(false);
    return;
  }
  setImmersive(true);
  // 不支持全屏接口时，CSS 让场景铺满窗口，效果相同
  if (root.requestFullscreen) await root.requestFullscreen().catch(() => {});
}

function handleFullscreenChange() {
  if (!document.fullscreenElement && state.immersive) setImmersive(false);
  resize();
}

function handleKeydown(event) {
  if (event.key === "Escape" && state.immersive && !document.fullscreenElement) setImmersive(false);
}

// 普通浏览时滚轮留给页面滚动；按住 Ctrl/⌘ 或触控板捏合，以及沉浸模式下才缩放
function handleWheel(event) {
  if (!state.controls) return;
  if (!(event.ctrlKey || event.metaKey || state.immersive)) return;
  event.preventDefault();
  zoomBy(event.deltaY > 0 ? 1.12 : 1 / 1.12);
}

function zoomBy(factor) {
  const offset = state.camera.position.clone().sub(state.controls.target);
  const length = MathUtils.clamp(offset.length() * factor, state.controls.minDistance, state.controls.maxDistance);
  state.camera.position.copy(state.controls.target).add(offset.setLength(length));
  state.controls.update();
  requestFrame();
}

function handleZoomClick(event) {
  if (state.controls) zoomBy(event.currentTarget.dataset.explorer === "zoom-in" ? 1 / 1.25 : 1.25);
}

// 直接点击模型：取命中点附近最近的部件
function handleCanvasClick(event) {
  if (!state.model || state.dragMoved) return;
  const rect = canvas.getBoundingClientRect();
  const pointer = new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, state.camera);
  const hit = raycaster.intersectObject(state.model, true).find((h) => h.object.material.visible !== false);
  if (!hit) return;
  let best = null;
  let bestDistance = 2.4;
  for (const [key, part] of Object.entries(PARTS)) {
    const d = hit.point.distanceTo(new Vector3(...part.target));
    if (d < bestDistance) {
      best = key;
      bestDistance = d;
    }
  }
  if (best) selectPart(best);
}

function handlePointerDown(event) {
  state.dragMoved = false;
  state.pointerStart = { x: event.clientX, y: event.clientY };
}

function handlePointerMove(event) {
  if (state.pointerStart && Math.hypot(event.clientX - state.pointerStart.x, event.clientY - state.pointerStart.y) > 5) state.dragMoved = true;
}

function createMarkers() {
  for (const button of partButtons) {
    const key = button.dataset.part;
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "explorer__marker";
    marker.dataset.marker = key;
    marker.tabIndex = -1;
    marker.setAttribute("aria-hidden", "true");
    marker.title = button.textContent;
    marker.addEventListener("click", () => selectPart(key));
    hotspotLayer.append(marker);
    state.markers.set(key, marker);
  }
}

// 每次绘制后把热点投影到画面上；被机身挡住的热点变暗
function updateMarkers() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const camPos = state.camera.position;
  for (const [key, marker] of state.markers) {
    const point = new Vector3(...PARTS[key].target);
    const projected = point.clone().project(state.camera);
    const onScreen = projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
    marker.hidden = !onScreen;
    if (!onScreen) continue;
    marker.style.transform = `translate(${((projected.x + 1) / 2) * width}px, ${((1 - projected.y) / 2) * height}px)`;
    const direction = point.clone().sub(camPos);
    const distance = direction.length();
    raycaster.set(camPos, direction.normalize());
    raycaster.far = distance - 0.35;
    const blocked = raycaster.intersectObject(state.model, true).some((h) => h.object.material.visible !== false);
    marker.classList.toggle("is-occluded", blocked);
  }
  raycaster.far = Infinity;
}

function resize() {
  if (!state.renderer) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  state.renderer.setSize(width, height, false);
  state.camera.aspect = width / height;
  // 竖屏加大视角，整艘探测器与长杆仍能留在画面内
  state.camera.fov = state.camera.aspect < 1 ? 58 : 40;
  // 宽屏左侧是说明栏：把投影中心移到右侧可见区域的中间，选中的部件不会被说明栏挡住
  const rail = root.querySelector(".explorer__rail");
  const railCovers = !state.immersive && getComputedStyle(root).display === "grid";
  const shift = railCovers ? rail.offsetWidth * 0.5 : 0;
  // 右下角是部件说明面板，投影中心同时略微上移
  if (shift) state.camera.setViewOffset(width, height, -shift, height * 0.1, width, height);
  else state.camera.clearViewOffset();
  state.camera.updateProjectionMatrix();
  requestFrame();
}

function step(now) {
  state.running = false;
  if (!state.visible || document.hidden) {
    state.lastTime = 0;
    return;
  }
  const dt = state.lastTime ? Math.min((now - state.lastTime) / 1000, 0.1) : 0;
  state.lastTime = now;
  let animating = false;
  if (state.tween) {
    const t = state.tween;
    t.elapsed += dt;
    const k = easeInOut(Math.min(t.elapsed / FLIGHT_SECONDS, 1));
    state.camera.position.lerpVectors(t.fromPos, t.to.position, k);
    state.controls.target.lerpVectors(t.fromTarget, t.to.target, k);
    if (k >= 1) state.tween = null;
    animating = true;
  }
  if (state.controls.update(dt) || state.controls.autoRotate) animating = true;
  state.renderer.render(state.scene, state.camera);
  updateMarkers();
  if (!root.classList.contains("is-ready")) {
    root.classList.add("is-ready");
    showStatus("");
  }
  if (animating || state.dragging) requestFrame();
  else state.lastTime = 0;
}

function requestFrame() {
  if (state.running || !state.renderer) return;
  state.running = true;
  requestAnimationFrame(step);
}

async function buildScene() {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("NO_WEBGL2");
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new Scene();
  scene.environment = createEnvironment(renderer, SUN_DIR);
  const sun = new DirectionalLight(0xfff4e6, 3);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sun, sun.target);
  // 拆解查看需要看清背光面的结构，环境光比飞掠场景亮
  scene.add(new AmbientLight(0x8a93b0, 0.55));
  scene.add(createStars(1400, 400));

  const gltf = await loadVoyager();
  const model = gltf.scene.clone(true);
  scene.add(model);

  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minDistance = 2.5;
  controls.maxDistance = 40;
  controls.autoRotateSpeed = 0.6;
  const start = viewFor(null);
  camera.position.copy(start.position);
  controls.target.copy(start.target);
  controls.update();
  controls.saveState();
  controls.addEventListener("change", requestFrame);
  controls.addEventListener("start", () => { state.dragging = true; requestFrame(); });
  controls.addEventListener("end", () => { state.dragging = false; });

  Object.assign(state, { renderer, scene, camera, controls, model });
  setControlsEnabled(!coarsePointer.matches);
  createMarkers();
  resize();
}

async function start() {
  showStatus("正在准备三维模型……");
  try {
    await buildScene();
  } catch (error) {
    root.classList.add("is-fallback");
    showStatus(error.message === "NO_WEBGL2"
      ? "三维未加载：当前浏览器不支持 WebGL 2。左侧的部件说明仍可逐项阅读。"
      : `三维未加载：模型解析失败（${error.message}）。左侧的部件说明仍可逐项阅读。`);
    console.error(error);
    return;
  }
  canvas.addEventListener("wheel", handleWheel, { passive: false });
  canvas.addEventListener("click", handleCanvasClick);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", requestFrame);
  requestFrame();
}

function handleVisibility(entries) {
  state.visible = entries[0].isIntersecting;
  // 接近视口时才建立场景，避免与首屏飞掠争抢首帧
  if (state.visible && !state.started) {
    state.started = true;
    start();
  }
  if (state.visible) requestFrame();
}

for (const button of partButtons) button.addEventListener("click", handlePartClick);
root.querySelector('[data-explorer="reset"]').addEventListener("click", handleReset);
for (const button of root.querySelectorAll('[data-explorer^="zoom"]')) button.addEventListener("click", handleZoomClick);
immersiveButton.addEventListener("click", handleImmersive);
document.addEventListener("fullscreenchange", handleFullscreenChange);
document.addEventListener("keydown", handleKeydown);
new IntersectionObserver(handleVisibility, { rootMargin: "200px 0px" }).observe(root);

if (__FLIGHT_DEBUG__) {
  window.__explorer = { state, selectPart, PARTS };
}
