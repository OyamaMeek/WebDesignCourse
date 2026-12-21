import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  MathUtils,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { loadVoyager, loadSaturn, createEnvironment, createStars } from "./assets.js";
import {
  PROBE_QUATERNION,
  SUN_DIR,
  INTRO_SECONDS,
  getScrollPose,
  getIntroPose,
  getDrift,
  blendPose,
  orbitPose,
  fovForAspect,
} from "./choreography.js";

const MAX_YAW = MathUtils.degToRad(25);
const MAX_PITCH = MathUtils.degToRad(8);
const KEY_YAW_STEP = MathUtils.degToRad(12);
const FADE_START = 0.84;
const FADE_END = 0.92;

const root = document.getElementById("flight");
const canvas = root.querySelector(".flight__canvas");
const status = root.querySelector(".flight__status");
const controls = root.querySelector(".flight__controls");
const openButton = document.getElementById("flight-open");
const pauseButton = controls.querySelector('[data-action="pause"]');
const captions = [...root.querySelectorAll(".caption")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  renderer: null,
  scene: null,
  camera: null,
  dishOffset: new Vector3(),
  running: false,
  visible: true,
  paused: false,
  staticMode: reducedMotion.matches,
  lastTime: 0,
  clock: 0,
  introElapsed: 0,
  introWeight: 0,
  progress: 0,
  shownProgress: 0,
  keyYaw: 0,
  dragYaw: 0,
  dragPitch: 0,
  dragging: false,
  dragStart: null,
  dirty: true,
};

function showStatus(text) {
  status.textContent = text;
  status.hidden = !text;
}

function scrollProgress() {
  const rect = root.getBoundingClientRect();
  const scrollable = root.offsetHeight - window.innerHeight;
  if (scrollable <= 0) return 0;
  return MathUtils.clamp(-rect.top / scrollable, 0, 1);
}

function prepareVoyager(gltf) {
  const model = gltf.scene.clone(true);
  const box = new Box3().setFromObject(model);
  const center = box.getCenter(new Vector3());
  model.position.sub(center);
  const probe = new Group();
  probe.add(model);
  probe.quaternion.copy(PROBE_QUATERNION);
  // 碟形天线中心在模型坐标中约为 (0, 1.5, 0)
  state.dishOffset.set(0, 1.5, 0).sub(center).applyQuaternion(PROBE_QUATERNION);
  return probe;
}

function prepareSaturn(gltf) {
  const saturn = gltf.scene;
  saturn.traverse((child) => {
    if (!child.isMesh) return;
    const material = child.material;
    if (material.name === "SaturnRings") {
      // 环带不受球体阴影计算，直接显示贴图亮度；关闭深度写入，避免上下两层环面互相遮挡
      child.material = new MeshBasicMaterial({
        map: material.map,
        transparent: true,
        depthWrite: false,
        side: material.side,
        color: new Color(0.92, 0.88, 0.82),
      });
      child.renderOrder = 1;
    } else {
      material.metalness = 0;
      material.roughness = 0.9;
      material.envMapIntensity = 0;
    }
  });
  return saturn;
}

async function buildScene() {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("NO_WEBGL2");

  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.background = new Color(0x000000);
  scene.environment = createEnvironment(renderer, SUN_DIR);

  const sunLight = new DirectionalLight(0xfff4e6, 3.2);
  sunLight.position.copy(SUN_DIR).multiplyScalar(10000);
  scene.add(sunLight, sunLight.target);
  scene.add(new AmbientLight(0x6f7a99, 0.12));
  scene.add(createStars(window.innerWidth < 768 ? 1800 : 3200, 30000));

  const [voyagerGltf, saturnGltf] = await Promise.all([loadVoyager(), loadSaturn()]);
  const probe = prepareVoyager(voyagerGltf);
  const saturn = prepareSaturn(saturnGltf);
  scene.add(saturn, probe);

  const camera = new PerspectiveCamera(45, 16 / 9, 0.5, 60000);
  Object.assign(state, { renderer, scene, camera, probe });
  resize();
}

function resize() {
  const { renderer, camera } = state;
  if (!renderer) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = fovForAspect(camera.aspect);
  camera.updateProjectionMatrix();
  state.dirty = true;
  requestFrame();
}

function currentPose() {
  const aspect = state.camera.aspect;
  let pose = getScrollPose(state.shownProgress, aspect);
  if (state.introWeight > 0) {
    pose = blendPose(pose, getIntroPose(state.introElapsed, state.dishOffset, aspect), state.introWeight);
  }
  let idleYaw = 0;
  if (!state.staticMode) {
    const drift = getDrift(state.clock);
    pose.probe.add(drift.probe);
    pose.camera.add(drift.camera);
    pose.target.add(drift.camera);
    idleYaw = drift.yaw;
  }
  const yaw = MathUtils.clamp(state.keyYaw + state.dragYaw, -MAX_YAW, MAX_YAW) + idleYaw;
  return orbitPose(pose, yaw, state.dragPitch);
}

// 字幕与进度条始终跟随页面位置，保证暂停后滚动仍能读到文字；暗场跟随画面使用的进度
function updateOverlay() {
  if (state.staticMode) return;
  const p = scrollProgress();
  root.style.setProperty("--progress", p.toFixed(3));
  root.style.setProperty("--fade", MathUtils.smoothstep(state.shownProgress, FADE_START, FADE_END).toFixed(3));
  for (const caption of captions) {
    const active = p >= Number(caption.dataset.from) && p < Number(caption.dataset.to);
    caption.classList.toggle("is-active", active);
    // 看不见的字幕不接收焦点，Tab 不会停在透明的链接上
    caption.inert = !active;
  }
}

function step(now) {
  state.running = false;
  if (!state.visible || document.hidden) return;
  // 恢复绘制时重置时间基准，切换标签或离开视口后不会一次跳过一大段
  const dt = state.lastTime ? Math.min((now - state.lastTime) / 1000, 0.1) : 0;
  state.lastTime = now;
  let animating = false;

  if (!state.paused && !state.staticMode) {
    state.clock += dt;
    animating = true;
    state.progress = scrollProgress();
    if (state.introWeight > 0) {
      state.introElapsed += dt;
      // 读者一开始滚动，开场在 0.4 秒内平滑交给滚动控制
      if (state.progress > 0.002) state.introWeight = Math.max(0, state.introWeight - dt / 0.4);
      else if (state.introElapsed >= INTRO_SECONDS) state.introWeight = 0;
    }
    state.shownProgress += (state.progress - state.shownProgress) * (1 - Math.exp(-dt * 6));
  }

  if (!state.dragging && !state.paused && state.dragYaw !== 0) {
    state.dragYaw *= Math.exp(-dt * 4);
    state.dragPitch *= Math.exp(-dt * 4);
    if (Math.abs(state.dragYaw) < 1e-4) state.dragYaw = state.dragPitch = 0;
    animating = true;
  }

  if (animating || state.dirty) {
    const pose = currentPose();
    state.camera.position.copy(pose.camera);
    state.camera.lookAt(pose.target);
    state.probe.position.copy(pose.probe);
    state.renderer.render(state.scene, state.camera);
    state.dirty = false;
    if (!root.classList.contains("is-ready")) {
      root.classList.add("is-ready");
      showStatus("");
    }
  }
  updateOverlay();
  if (animating) requestFrame();
  else state.lastTime = 0;
}

function requestFrame() {
  if (state.running || !state.renderer) return;
  state.running = true;
  requestAnimationFrame(step);
}

function markDirty() {
  state.dirty = true;
  requestFrame();
}

function handlePointerDown(event) {
  if (event.pointerType === "touch") return;
  state.dragging = true;
  state.dragStart = { x: event.clientX, y: event.clientY, yaw: state.dragYaw, pitch: state.dragPitch };
  canvas.setPointerCapture(event.pointerId);
}

function handlePointerMove(event) {
  if (!state.dragging) return;
  const dx = (event.clientX - state.dragStart.x) / canvas.clientWidth;
  const dy = (event.clientY - state.dragStart.y) / canvas.clientHeight;
  state.dragYaw = MathUtils.clamp(state.dragStart.yaw - dx * 1.6, -MAX_YAW, MAX_YAW);
  state.dragPitch = MathUtils.clamp(state.dragStart.pitch + dy * 0.6, -MAX_PITCH, MAX_PITCH);
  markDirty();
}

function handlePointerUp(event) {
  if (!state.dragging) return;
  state.dragging = false;
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  requestFrame();
}

// 触屏：横向滑动绕看，竖向滑动保留给页面滚动（canvas 设了 touch-action: pan-y）
function handleTouchStart(event) {
  const t = event.touches[0];
  state.dragStart = { x: t.clientX, y: t.clientY, yaw: state.dragYaw, pitch: 0 };
  state.dragging = true;
}

function handleTouchMove(event) {
  if (!state.dragging) return;
  const t = event.touches[0];
  const dx = (t.clientX - state.dragStart.x) / canvas.clientWidth;
  state.dragYaw = MathUtils.clamp(state.dragStart.yaw - dx * 1.6, -MAX_YAW, MAX_YAW);
  markDirty();
}

function handleTouchEnd() {
  state.dragging = false;
  requestFrame();
}

function handleControlClick(event) {
  const action = event.currentTarget.dataset.action;
  if (action === "left") state.keyYaw = Math.max(state.keyYaw - KEY_YAW_STEP, -MAX_YAW);
  if (action === "right") state.keyYaw = Math.min(state.keyYaw + KEY_YAW_STEP, MAX_YAW);
  if (action === "reset") {
    state.keyYaw = 0;
    state.dragYaw = 0;
    state.dragPitch = 0;
  }
  if (action === "pause") setPaused(!state.paused);
  markDirty();
}

function setPaused(paused) {
  state.paused = paused;
  pauseButton.setAttribute("aria-pressed", String(paused));
  pauseButton.textContent = paused ? "恢复动态" : "暂停动态";
  state.lastTime = 0;
  // 暂停时停止开场，恢复时从当前滚动位置平滑接续
  if (paused) state.introWeight = 0;
}

function handleVisibility(entries) {
  state.visible = entries[0].isIntersecting;
  if (state.visible) {
    state.lastTime = 0;
    markDirty();
  }
}

function handlePageVisibility() {
  state.lastTime = 0;
  if (!document.hidden) requestFrame();
}

function handleScroll() {
  if (!state.paused && !state.staticMode) requestFrame();
  else updateOverlay();
}

async function start() {
  showStatus("正在加载三维模型……");
  try {
    await buildScene();
  } catch (error) {
    // 失败后改用与减少动态相同的静态版式：取消长滚动段，封面在上、全部字幕按普通流排列
    root.classList.add("is-fallback", "is-static");
    for (const caption of captions) caption.inert = false;
    showStatus(error.message === "NO_WEBGL2"
      ? "三维未加载：当前浏览器不支持 WebGL 2。封面、文字和下方照片不受影响。"
      : `三维未加载：模型解析失败（${error.message}）。封面、文字和下方照片不受影响。`);
    console.error(error);
    return;
  }

  controls.hidden = false;
  for (const button of controls.querySelectorAll("button")) button.addEventListener("click", handleControlClick);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);
  canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
  canvas.addEventListener("touchmove", handleTouchMove, { passive: true });
  canvas.addEventListener("touchend", handleTouchEnd);
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", handlePageVisibility);
  new IntersectionObserver(handleVisibility).observe(root);

  state.progress = state.shownProgress = state.staticMode ? 0 : scrollProgress();
  // 开场只在页面停在顶部时播放一次
  state.introWeight = !state.staticMode && state.progress < 0.002 ? 1 : 0;
  markDirty();
}

// 调试构建（--define:__FLIGHT_DEBUG__=true）才暴露内部状态给验收脚本；正式构建中条件为 false，不会执行
if (__FLIGHT_DEBUG__) {
  window.__flight = { state, scrollProgress, currentPose, markDirty };
}

function handleOpenClick() {
  openButton.hidden = true;
  start();
}

if (state.staticMode) {
  // 减少动态：先只显示静帧和全部文字，读者主动点开后才加载可拖动查看的三维场景
  root.classList.add("is-static");
  openButton.hidden = false;
  openButton.addEventListener("click", handleOpenClick);
  pauseButton.hidden = true;
} else {
  start();
}
