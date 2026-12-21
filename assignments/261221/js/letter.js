// 交互 05：回信表单的本地校验与明信片预览；探测器名称来自 js/data.js
const TOPICS = {
  "earth-moon": { label: "1977 · 地月合影", probes: ["v1"] },
  jupiter: { label: "1979 · 飞越木星", probes: ["v1", "v2"] },
  saturn: { label: "1980—1981 · 飞越土星", probes: ["v1", "v2"] },
  uranus: { label: "1986 · 飞越天王星", probes: ["v2"] },
  neptune: { label: "1989 · 飞越海王星", probes: ["v2"] },
  "pale-blue-dot": { label: "1990 · 暗淡蓝点", probes: ["v1"] },
};
const MESSAGE_MIN = 15;
const MESSAGE_MAX = 300;
const SENDER_MAX = 20;

function findLetterProblem(probe, topic, message) {
  if (!Object.hasOwn(PROBES, probe)) return { field: "probe", message: "请选择收信的探测器。" };
  if (!Object.hasOwn(TOPICS, topic)) return { field: "topic", message: "请选择一段任务片段。" };
  if (!TOPICS[topic].probes.includes(probe)) {
    const text = probe === "v1"
      ? "旅行者 1 号没有飞过这颗行星，只有 2 号飞过。请改选 2 号或换一段航程。"
      : "这张照片由旅行者 1 号拍摄。请改选 1 号或换一段航程。";
    return { field: "probe", message: text };
  }
  const length = String(message).trim().length;
  if (length < MESSAGE_MIN) {
    return { field: "message", message: `正文至少 ${MESSAGE_MIN} 个字符（首尾空白不计），现在是 ${length} 个。` };
  }
  if (length > MESSAGE_MAX) {
    return { field: "message", message: `正文最多 ${MESSAGE_MAX} 个字符（首尾空白不计），现在是 ${length} 个。` };
  }
  return null;
}

// 可在控制台直接调用：通过时返回空字符串，否则返回第一条错误说明
function checkLetter(probe, topic, message) {
  const problem = findLetterProblem(probe, topic, message);
  return problem ? problem.message : "";
}

const FIELD_IDS = { sender: "sender", email: "email", letterDate: "letter-date", probe: "probe-v1", topic: "topic", message: "message", localOnly: "local-only" };

function fieldContainer(name) {
  return name === "probe"
    ? document.getElementById("probe-field")
    : document.getElementById(FIELD_IDS[name]).closest(".field");
}

function clearErrors() {
  for (const error of document.querySelectorAll("#letter-form .field__error")) error.remove();
  for (const box of document.querySelectorAll("#letter-form .is-invalid")) box.classList.remove("is-invalid");
  for (const input of document.querySelectorAll("#letter-form [aria-invalid]")) input.removeAttribute("aria-invalid");
  document.getElementById("letter-msg").hidden = true;
}

function showError(name, text) {
  const box = fieldContainer(name);
  const input = document.getElementById(FIELD_IDS[name]);
  const error = document.createElement("p");
  error.className = "field__error";
  error.id = `${FIELD_IDS[name]}-error`;
  error.textContent = text;
  box.classList.add("is-invalid");
  box.appendChild(error);
  input.setAttribute("aria-invalid", "true");
  const msg = document.getElementById("letter-msg");
  msg.textContent = text;
  msg.hidden = false;
  input.focus();
}

function hidePreview() {
  document.getElementById("postcard").hidden = true;
  document.getElementById("postcard-actions").hidden = true;
  document.getElementById("preview-msg").hidden = true;
  document.getElementById("preview-empty").hidden = false;
}

function findFormProblem(form) {
  const sender = form.elements.sender.value.trim();
  if (sender.length < 1 || sender.length > SENDER_MAX) {
    return { field: "sender", message: `请填写署名，去掉首尾空格后为 1 至 ${SENDER_MAX} 个字符。` };
  }
  if (!form.elements.email.checkValidity()) return { field: "email", message: "请填写完整的邮箱地址，格式为“用户名@域名”，域名中带点号。" };
  if (!form.elements.letterDate.checkValidity()) return { field: "letterDate", message: "请选择写信日期。" };
  const letterProblem = findLetterProblem(form.elements.probe.value, form.elements.topic.value, form.elements.message.value);
  if (letterProblem) return letterProblem;
  if (!form.elements.localOnly.checked) return { field: "localOnly", message: "请勾选确认：明信片只在本页预览。" };
  return null;
}

function showPostcard(form) {
  const probe = form.elements.probe.value;
  const topic = form.elements.topic.value;
  const date = document.getElementById("postcard-date");
  document.getElementById("postcard-to").textContent = PROBES[probe].name;
  document.getElementById("postcard-topic").textContent = TOPICS[topic].label;
  document.getElementById("postcard-body").textContent = form.elements.message.value.trim();
  document.getElementById("postcard-sender").textContent = form.elements.sender.value.trim();
  document.getElementById("postcard-sender").textContent = form.elements.sender.value.trim();
  document.getElementById("postcard-email").textContent = form.elements.email.value.trim();
  date.dateTime = form.elements.letterDate.value;
  date.textContent = form.elements.letterDate.value;
  document.getElementById("postcard-stamp").style.color = form.elements.stampColor.value;
  renderPostcardArt(probe, topic);
  document.getElementById("postcard").hidden = false;
  document.getElementById("postcard-actions").hidden = false;
  document.getElementById("postcard-download-msg").textContent = "";
  document.getElementById("preview-empty").hidden = true;
  document.getElementById("preview-msg").hidden = false;
  window.playSoundCue?.("arrive");
}

// 原生校验拦截时不会触发 submit，先撤下上一次业务校验留下的提示，避免与浏览器气泡指向不同字段
function handleLetterInvalid() {
  clearErrors();
}

function handleLetterSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  clearErrors();
  hidePreview();
  const problem = findFormProblem(form);
  if (problem) {
    showError(problem.field, problem.message);
    return;
  }
  showPostcard(form);
}

function handleLetterInput(event) {
  if (event.target.id === "message") updateCounter();
  if (!document.getElementById("postcard").hidden) hidePreview();
}

function handleLetterReset() {
  clearErrors();
  hidePreview();
  // reset 事件在控件还原之前触发，计数需要等还原完成
  setTimeout(updateCounter, 0);
}

function updateCounter() {
  const length = document.getElementById("message").value.trim().length;
  document.getElementById("message-count").textContent = `${length} / ${MESSAGE_MAX}`;
}

// 从航线图、照片页带来的探测器和航程，打开页面时直接选中
function restoreLetterChoice(form) {
  const probe = readSiteParam("probe");
  const topic = readSiteParam("topic");
  if (Object.hasOwn(PROBES, probe ?? "")) form.elements.probe.value = probe;
  if (Object.hasOwn(TOPICS, topic ?? "")) form.elements.topic.value = topic;
}

const letterForm = document.getElementById("letter-form");
// 设置写信日期为今天，避免浏览器默认值为空
const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, "0");
const day = String(today.getDate()).padStart(2, "0");

letterForm.elements.letterDate.defaultValue = `${year}-${month}-${day}`;

restoreLetterChoice(letterForm);
letterForm.addEventListener("invalid", handleLetterInvalid, true);
letterForm.addEventListener("submit", handleLetterSubmit);
letterForm.addEventListener("input", handleLetterInput);
letterForm.addEventListener("change", handleLetterInput);
letterForm.addEventListener("reset", handleLetterReset);
updateCounter();
