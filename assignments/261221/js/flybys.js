// 交互 02：按探测器和行星两个条件筛选六次飞掠。六条记录 FLYBYS 在 js/data.js，航线图读取同一份数据
const filterState = { probe: "all", planet: "all" };

function createFlybyItem(flyby) {
  const item = document.createElement("li");
  item.className = "card flyby";

  const time = document.createElement("time");
  time.dateTime = flyby.month;
  time.textContent = flyby.label;

  const body = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = `${flyby.planetName} · ${PROBES[flyby.probe].name}`;
  const clue = document.createElement("p");
  clue.textContent = flyby.clue;
  body.appendChild(title);
  body.appendChild(clue);

  const link = document.createElement("a");
  link.className = "link-more";
  link.href = flyby.link;
  link.textContent = "详情";

  const badge = document.createElement("span");
  badge.className = `card__badge card__badge--${flyby.probe}`;
  badge.textContent = flyby.probe === "v1" ? "1 号" : "2 号";

  item.appendChild(time);
  item.appendChild(body);
  item.appendChild(link);
  item.appendChild(badge);
  return item;
}

function explainEmpty(probe, planet) {
  if (probe === "v1" && (planet === "uranus" || planet === "neptune")) {
    return "旅行者 1 号没有飞过这颗行星：它在土星之后向北离开了行星轨道面，只有 2 号继续飞往天王星和海王星。";
  }
  return "没有符合这两个条件的飞掠记录。";
}

function renderFlybys() {
  const list = document.getElementById("flyby-list");
  const empty = document.getElementById("flyby-empty");
  list.replaceChildren();

  let count = 0;
  for (let i = 0; i < FLYBYS.length; i++) {
    const flyby = FLYBYS[i];
    if (filterState.probe !== "all" && flyby.probe !== filterState.probe) continue;
    if (filterState.planet !== "all" && flyby.planet !== filterState.planet) continue;
    list.appendChild(createFlybyItem(flyby));
    count++;
  }

  document.getElementById("flyby-count").replaceChildren(
    "共 ",
    Object.assign(document.createElement("strong"), { textContent: String(count) }),
    " 次飞掠"
  );
  list.hidden = count === 0;
  empty.hidden = count !== 0;
  if (count === 0) {
    document.getElementById("flyby-empty-text").textContent = explainEmpty(filterState.probe, filterState.planet);
  }

  for (const button of document.querySelectorAll("[data-probe]")) {
    button.setAttribute("aria-pressed", String(button.dataset.probe === filterState.probe));
  }
  for (const button of document.querySelectorAll("[data-planet]")) {
    button.setAttribute("aria-pressed", String(button.dataset.planet === filterState.planet));
  }
  // 航线图在 routemap.js 中，加载后同步高亮；所选条件写入跨页状态
  if (typeof syncRouteMap === "function") syncRouteMap();
  writeSiteState({
    flybyProbe: filterState.probe,
    flybyPlanet: filterState.planet,
    planet: filterState.planet === "all" ? readSiteState().planet : filterState.planet,
  });
}

// 年表按钮与航线图共用的入口
function setFlybyFilter(probe, planet) {
  filterState.probe = probe;
  filterState.planet = planet;
  renderFlybys();
}

function handleProbeClick(event) {
  setFlybyFilter(event.currentTarget.dataset.probe, filterState.planet);
}

function handlePlanetClick(event) {
  setFlybyFilter(filterState.probe, event.currentTarget.dataset.planet);
}

function clearFilters() {
  setFlybyFilter("all", "all");
}

// 从其他页面带着行星或探测器进入时（如 flybys.html?planet=saturn），按参数打开；否则恢复上次的两个条件
function restoreFilters() {
  const saved = readSiteState();
  const planet = readSiteParam("planet") ?? saved.flybyPlanet;
  const probe = readSiteParam("probe") ?? saved.flybyProbe;
  if (planet && Object.hasOwn(PLANETS, planet) && planet !== "earth") filterState.planet = planet;
  if (probe && (probe === "all" || Object.hasOwn(PROBES, probe))) filterState.probe = probe;
}

for (const button of document.querySelectorAll("[data-probe]")) {
  button.addEventListener("click", handleProbeClick);
}
for (const button of document.querySelectorAll("[data-planet]")) {
  button.addEventListener("click", handlePlanetClick);
}
document.getElementById("flyby-clear").addEventListener("click", clearFilters);
restoreFilters();
renderFlybys();
