// 交互 05：回信表单本地校验与明信片预览，探测器名称来自 js/data.js
const TOPICS = {
  "earth-moon": { label: "1977 · 地月合影", probes: ["v1"] },
  jupiter: { label: "1979 · 飞越木星", probes: ["v1", "v2"] },
  saturn: { label: "1980—1981 · 飞越土星", probes: ["v1", "v2"] },
  uranus: { label: "1986 · 飞越天王星", probes: ["v2"] },
  neptune: { label: "1989 · 飞越海王星", probes: ["v2"] },
  "pale-blue-dot": { label: "1990 · 暗淡蓝点", probes: ["v1"] },
};

const SENDER_MAX = 20;
const MESSAGE_MIN = 1;
const MESSAGE_MAX = 300;

// 业务规则校验：通过返回空字符串，否则返回错误提示
function checkLetter(probe, topic, message) {
  if (!PROBES[probe]) {
    return "请选择收信的探测器。";
  }
  if (!TOPICS[topic]) {
    return "请选择一段任务片段。";
  }
  // includes 检查该航程允许的探测器。例如海王星只允许 v2，选 v1 就会进入错误分支。
  if (!TOPICS[topic].probes.includes(probe)) {
    if (probe === "v1") {
      return "旅行者 1 号没有飞过这颗行星，只有 2 号飞过。请改选 2 号或换一段航程。";
    }
    return "这张照片由旅行者 1 号拍摄。请改选 1 号或换一段航程。";
  }
  const length = String(message).trim().length;
  if (length < MESSAGE_MIN) {
    return `正文至少 ${MESSAGE_MIN} 个字符（首尾空白不计），现在是 ${length} 个。`;
  }
  if (length > MESSAGE_MAX) {
    return `正文最多 ${MESSAGE_MAX} 个字符（首尾空白不计），现在是 ${length} 个。`;
  }
  return "";
}

function showError(text, focusId) {
  const msg = document.getElementById("letter-msg");
  msg.textContent = text;
  msg.hidden = false;
  document.getElementById(focusId).focus();
}

function clearError() {
  const msg = document.getElementById("letter-msg");
  msg.textContent = "";
  msg.hidden = true;
}

function hidePreview() {
  document.getElementById("postcard").hidden = true;
  document.getElementById("preview-msg").hidden = true;
  document.getElementById("preview-empty").hidden = false;
}

function showPostcard(sender, email, probe, topic, message) {
  // textContent 把输入当作纯文本显示，即使正文含有 HTML 标签也不会被解析。
  document.getElementById("postcard-to").textContent = PROBES[probe].name;
  document.getElementById("postcard-topic").textContent = TOPICS[topic].label;
  document.getElementById("postcard-body").textContent = message;
  document.getElementById("postcard-sender").textContent = sender;
  document.getElementById("postcard-email").textContent = email;
  document.getElementById("postcard").hidden = false;
  document.getElementById("preview-empty").hidden = true;
  document.getElementById("preview-msg").hidden = false;
}

function handleLetterSubmit(event) {
  // 阻止浏览器默认提交，留在当前页面校验并生成预览。
  event.preventDefault();
  clearError();
  hidePreview();

  const form = event.currentTarget;
  // 按控件的 name 读取值。trim() 去掉首尾空白，便于识别只输入空格的情况。
  const sender = form.elements.sender.value.trim();
  const email = form.elements.email.value.trim();
  const probe = form.elements.probe.value;
  const topic = form.elements.topic.value;
  const message = form.elements.message.value.trim();

  if (sender.length < 1 || sender.length > SENDER_MAX) {
    showError(`请填写署名，去掉首尾空白后为 1 至 ${SENDER_MAX} 个字符。`, "sender");
    return;
  }

  // type="email" 允许部分不带点号的域名，这里额外要求 @ 后面包含点号。
  const emailParts = email.split("@");
  if (emailParts.length !== 2 || !emailParts[0] || !emailParts[1].includes(".")) {
    showError("请填写完整的邮箱地址，例如 name@example.com。", "email");
    return;
  }

  const error = checkLetter(probe, topic, message);
  if (error) {
    let focusId = "message";
    if (!PROBES[probe]) {
      focusId = "probe-v1";
    } else if (!TOPICS[topic]) {
      focusId = "topic";
    } else if (!TOPICS[topic].probes.includes(probe)) {
      focusId = "probe-v1";
    }
    showError(error, focusId);
    return;
  }

  if (!form.elements.localOnly.checked) {
    showError("请勾选确认：明信片仅在本页预览。", "local-only");
    return;
  }

  showPostcard(sender, email, probe, topic, message);
}

function handleLetterInput() {
  clearError();
  hidePreview();
}

function handleLetterReset() {
  clearError();
  hidePreview();
}

// 从航线图跳转过来时，自动选中链接里的探测器和航程
function restoreLetterChoice(form) {
  const probe = readSiteParam("probe");
  const topic = readSiteParam("topic");
  if (probe && PROBES[probe]) {
    form.elements.probe.value = probe;
  }
  if (topic && TOPICS[topic]) {
    form.elements.topic.value = topic;
  }
}

const letterForm = document.getElementById("letter-form");
restoreLetterChoice(letterForm);
// 在表单上监听 submit，点击生成按钮和按回车提交都会走同一套校验。
letterForm.addEventListener("submit", handleLetterSubmit);
// 编辑或更改选项后隐藏旧预览，避免明信片内容与当前表单不一致。
letterForm.addEventListener("input", handleLetterInput);
letterForm.addEventListener("change", handleLetterInput);
letterForm.addEventListener("reset", handleLetterReset);
