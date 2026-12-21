// 交互 06：展开或收起“这张照片是怎样处理的”
const NOTE_LABEL = "这张照片是怎样处理的";

function setNoteState(button, expanded) {
  const panel = document.getElementById(button.getAttribute("aria-controls"));
  panel.hidden = !expanded;
  button.setAttribute("aria-expanded", String(expanded));
  button.textContent = `${expanded ? "收起" : "展开"}：${NOTE_LABEL}`;
}

function toggleNote(event) {
  const button = event.currentTarget;
  setNoteState(button, button.getAttribute("aria-expanded") !== "true");
}

// 没有脚本时说明默认可读；脚本加载后才收起并显示按钮
for (const button of document.querySelectorAll(".note-toggle")) {
  setNoteState(button, false);
  button.hidden = false;
  button.addEventListener("click", toggleNote);
}
