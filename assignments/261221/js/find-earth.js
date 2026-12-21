// 寻找地球：在《暗淡蓝点》原图上点击猜测位置，可用放大镜和分级提示，最后揭晓答案
// 地球在 5230 × 5175 的原图中位于 (3110, 2689)：按亮度和蓝色分量逐像素检索，整张图只有这一个淡蓝色亮点
const EARTH = { x: 3110, y: 2689, width: 5230, height: 5175 };
const FOUND_RADIUS = 0.03;
const LENS_ZOOM = 6;
const INSET_ZOOM = 80;

const finder = {
  root: document.getElementById("finder"),
  photo: null,
  img: null,
  lens: null,
  feedback: null,
  hints: 0,
  revealed: false,
  marks: true,
  guesses: 0,
};

const FINDER_HINTS = [
  { text: "提示 1：地球在画面中心略偏右。照片上方的两条刻度之间就是它所在的竖条。", className: "show-hint-1" },
  { text: "提示 2：高度大约在画面正中稍下。左侧的两条刻度标出了它所在的横条。", className: "show-hint-2" },
  { text: "提示 3：两条范围相交的方框里，有一条贯穿画面的光带。地球是光带里一个淡蓝色的小点。", className: "show-hint-3" },
];

function earthFraction() {
  return { x: EARTH.x / EARTH.width, y: EARTH.y / EARTH.height };
}

function photoPoint(event) {
  const rect = finder.img.getBoundingClientRect();
  return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height, rect };
}

function setFeedback(text, tone = "") {
  finder.feedback.textContent = text;
  finder.feedback.dataset.tone = tone;
}

// 方向提示：只说偏差较大的方向，避免一次透露全部坐标
function directionHint(dx, dy) {
  const parts = [];
  if (Math.abs(dx) > FOUND_RADIUS) parts.push(dx > 0 ? "再往右" : "再往左");
  if (Math.abs(dy) > FOUND_RADIUS) parts.push(dy > 0 ? "再往下" : "再往上");
  return parts.join("、");
}

function handlePhotoClick(event) {
  if (finder.revealed) return;
  const point = photoPoint(event);
  const target = earthFraction();
  const dx = target.x - point.x;
  const dy = target.y - point.y;
  const distance = Math.hypot(dx, dy);
  finder.guesses++;
  placeGuess(point);
  if (distance <= FOUND_RADIUS) {
    revealEarth(true);
    return;
  }
  const near = distance < 0.1 ? "很近了" : distance < 0.25 ? "方向对了一半" : "还差得远";
  setFeedback(`第 ${finder.guesses} 次：${near}，${directionHint(dx, dy)}。`, distance < 0.1 ? "near" : "");
  window.playSoundCue?.("tap");
}

function placeGuess(point) {
  let mark = finder.photo.querySelector(".finder__guess");
  if (!mark) {
    mark = document.createElement("span");
    mark.className = "finder__guess";
    mark.setAttribute("aria-hidden", "true");
    finder.photo.append(mark);
  }
  mark.style.left = `${point.x * 100}%`;
  mark.style.top = `${point.y * 100}%`;
}

function showNextHint() {
  if (finder.hints >= FINDER_HINTS.length) return;
  const hint = FINDER_HINTS[finder.hints];
  finder.photo.classList.add(hint.className);
  finder.hints++;
  setFeedback(hint.text);
  const button = finder.root.querySelector('[data-finder="hint"]');
  button.disabled = finder.hints >= FINDER_HINTS.length;
  button.textContent = finder.hints >= FINDER_HINTS.length ? "提示已用完" : `再给一条提示（${finder.hints}/${FINDER_HINTS.length}）`;
}

function revealEarth(byGuess) {
  finder.revealed = true;
  finder.root.classList.add("is-revealed");
  setMarks(true);
  const tries = byGuess ? `你用了 ${finder.guesses} 次${finder.hints ? `和 ${finder.hints} 条提示` : ""}找到了它。` : "";
  setFeedback(`${tries}地球在这里：原图第 ${EARTH.x} 列、第 ${EARTH.y} 行附近。拍摄时它在相机里不到一个像素，NASA 估算约 0.12 像素；2020 年重制版放大处理后，这个亮点约有十几个像素宽。`, byGuess ? "found" : "");
  finder.root.querySelector('[data-finder="answer"]').disabled = true;
  finder.root.querySelector('[data-finder="hint"]').disabled = true;
  finder.root.querySelector('[data-finder="marks"]').hidden = false;
  writeSiteState({ earthFound: true });
  window.playSoundCue?.(byGuess ? "found" : "arrive");
}

// 标记只叠加在照片上方；关闭后照片回到没有任何标注的原图
function setMarks(on) {
  finder.marks = on;
  finder.photo.classList.toggle("is-unmarked", !on);
  const button = finder.root.querySelector('[data-finder="marks"]');
  button.setAttribute("aria-pressed", String(on));
  button.textContent = on ? "隐藏标记，看原图" : "显示标记";
}

function resetFinder() {
  finder.hints = 0;
  finder.guesses = 0;
  finder.revealed = false;
  finder.root.classList.remove("is-revealed");
  finder.photo.classList.remove("show-hint-1", "show-hint-2", "show-hint-3");
  finder.photo.querySelector(".finder__guess")?.remove();
  setMarks(true);
  const hint = finder.root.querySelector('[data-finder="hint"]');
  hint.disabled = false;
  hint.textContent = "给我一条提示";
  finder.root.querySelector('[data-finder="answer"]').disabled = false;
  finder.root.querySelector('[data-finder="marks"]').hidden = true;
  const aid = matchMedia("(hover: hover)").matches ? "把鼠标移到照片上会出现放大镜。" : "看不清时，用“全屏放大查看原图”双指放大。";
  setFeedback(`在照片上点一下你认为是地球的位置。${aid}`);
}

function handleFinderButton(event) {
  const action = event.currentTarget.dataset.finder;
  if (action === "hint") showNextHint();
  else if (action === "answer") revealEarth(false);
  else if (action === "marks") setMarks(!finder.marks);
  else if (action === "reset") resetFinder();
}

// 放大镜：同一张图作为背景，按放大倍数平移；只在有悬停能力的指针设备上出现
function handleLensMove(event) {
  if (event.pointerType !== "mouse") return;
  const { x, y, rect } = photoPoint(event);
  if (x < 0 || x > 1 || y < 0 || y > 1) {
    finder.lens.hidden = true;
    return;
  }
  const size = finder.lens.offsetWidth || 180;
  finder.lens.hidden = false;
  finder.lens.style.left = `${x * rect.width}px`;
  finder.lens.style.top = `${y * rect.height}px`;
  finder.lens.style.backgroundSize = `${rect.width * LENS_ZOOM}px ${rect.height * LENS_ZOOM}px`;
  finder.lens.style.backgroundPosition = `${size / 2 - x * rect.width * LENS_ZOOM}px ${size / 2 - y * rect.height * LENS_ZOOM}px`;
}

function hideLens() {
  finder.lens.hidden = true;
}

function buildFinderOverlay() {
  const target = earthFraction();
  finder.photo.style.setProperty("--earth-x", `${target.x * 100}%`);
  finder.photo.style.setProperty("--earth-y", `${target.y * 100}%`);
  const overlay = document.createElement("div");
  overlay.className = "finder__overlay";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `
    <span class="finder__tick finder__tick--x"></span>
    <span class="finder__tick finder__tick--y"></span>
    <span class="finder__box"></span>
    <span class="finder__ring"></span>
    <span class="finder__inset"></span>`;
  finder.lens = document.createElement("span");
  finder.lens.className = "finder__lens";
  finder.lens.hidden = true;
  finder.lens.setAttribute("aria-hidden", "true");
  const src = finder.img.currentSrc || finder.img.src;
  finder.lens.style.backgroundImage = `url("${src}")`;
  // 答案旁的局部放大：整张图放大到小方框宽度的 INSET_ZOOM 倍，并让地球落在方框中心
  const inset = overlay.querySelector(".finder__inset");
  const h = INSET_ZOOM * (EARTH.height / EARTH.width);
  inset.style.backgroundImage = `url("${src}")`;
  inset.style.backgroundSize = `${INSET_ZOOM * 100}% auto`;
  inset.style.backgroundPosition = `${((INSET_ZOOM * target.x - 0.5) / (INSET_ZOOM - 1)) * 100}% ${((h * target.y - 0.5) / (h - 1)) * 100}%`;
  finder.photo.append(overlay, finder.lens);
}

function initFinder() {
  if (!finder.root) return;
  finder.photo = finder.root.querySelector(".finder__photo");
  finder.img = finder.photo.querySelector("img");
  finder.feedback = document.getElementById("finder-feedback");
  buildFinderOverlay();
  finder.img.addEventListener("click", handlePhotoClick);
  finder.photo.addEventListener("pointermove", handleLensMove);
  finder.photo.addEventListener("pointerleave", hideLens);
  for (const button of finder.root.querySelectorAll("[data-finder]")) button.addEventListener("click", handleFinderButton);
  finder.root.querySelector(".finder__controls").hidden = false;
  finder.root.classList.add("is-ready");
  resetFinder();
}

initFinder();
