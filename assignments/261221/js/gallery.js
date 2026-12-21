// 交互 03：按拍摄主题筛选六张照片，同时重绘展墙与资料表；照片数据来自 js/data.js
let currentTopic = "all";

const GALLERY_TOPICS = ["all", "planets", "earth"];

function createCell(tag, content) {
  const cell = document.createElement(tag);
  if (typeof content === "string") cell.textContent = content;
  else cell.appendChild(content);
  return cell;
}

function createLink(href, text, external) {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  if (external) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  return link;
}

function createImage(photo, className) {
  const img = document.createElement("img");
  img.className = className;
  img.src = photo.file;
  img.width = photo.width;
  img.height = photo.height;
  img.alt = photo.alt;
  img.loading = "lazy";
  return img;
}

function createRow(photo) {
  const row = document.createElement("tr");
  const time = document.createElement("time");
  time.dateTime = photo.date;
  time.textContent = photo.date;
  const subject = createCell("th", photo.subject);
  subject.scope = "row";
  const source = document.createElement("td");
  source.append(createLink(photo.url, photo.id, true), ` · ${photo.credit}`);

  row.append(
    createCell("td", createImage(photo, "thumb")),
    createCell("td", time),
    createCell("td", PROBES[photo.probe].name),
    subject,
    source,
    createCell("td", createLink(photo.page, photo.pageTitle, false))
  );
  return row;
}

// 展墙上的版式由照片比例决定；《暗淡蓝点》作为整面墙的主展品
function plateShape(photo) {
  if (photo.id === "PIA23645") return "feature";
  if (photo.width / photo.height > 1.2) return "landscape";
  return "portrait";
}

function createPlate(photo) {
  const plate = document.createElement("article");
  plate.className = `plate plate--${plateShape(photo)} plate--${photo.probe}`;
  const frame = document.createElement("button");
  frame.type = "button";
  frame.className = "plate__frame";
  frame.dataset.view = photo.id;
  frame.setAttribute("aria-label", `全屏查看：${photo.subject}`);
  frame.appendChild(createImage(photo, ""));

  const label = document.createElement("div");
  label.className = "plate__label";
  const year = document.createElement("p");
  year.className = "plate__year";
  year.setAttribute("aria-hidden", "true");
  year.textContent = photo.date.slice(0, 4);
  const title = document.createElement("h3");
  title.textContent = photo.subject;
  const meta = document.createElement("p");
  meta.className = "plate__meta";
  const time = document.createElement("time");
  time.dateTime = photo.date;
  time.textContent = photo.date;
  meta.append(time, `，${PROBES[photo.probe].name}拍摄，${photo.id}`);
  const note = document.createElement("p");
  note.textContent = photo.note;
  const more = createLink(photo.page, "读解读", false);
  more.className = "link-more";
  label.append(year, title, meta, note, more);
  plate.append(frame, label);
  return plate;
}

function renderGallery() {
  const body = document.getElementById("gallery-body");
  const grid = document.getElementById("gallery-grid");
  body.replaceChildren();
  grid.replaceChildren();

  let count = 0;
  for (const photo of PHOTOS) {
    if (currentTopic !== "all" && photo.topic !== currentTopic) continue;
    body.appendChild(createRow(photo));
    grid.appendChild(createPlate(photo));
    count++;
  }

  document.getElementById("gallery-count").replaceChildren(
    "显示 ",
    Object.assign(document.createElement("strong"), { textContent: String(count) }),
    " 张照片"
  );
  for (const button of document.querySelectorAll("[data-topic]")) {
    button.setAttribute("aria-pressed", String(button.dataset.topic === currentTopic));
  }
  writeSiteState({ galleryTopic: currentTopic });
}

function handleTopicClick(event) {
  currentTopic = event.currentTarget.dataset.topic;
  renderGallery();
}

function restoreTopic() {
  const wanted = readSiteParam("topic") ?? readSiteState().galleryTopic;
  if (GALLERY_TOPICS.includes(wanted)) currentTopic = wanted;
}

for (const button of document.querySelectorAll("[data-topic]")) {
  button.addEventListener("click", handleTopicClick);
}
restoreTopic();
renderGallery();
