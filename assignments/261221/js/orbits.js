// 行星与探测器位置（日心黄道坐标，单位：天文单位 AU）
// 行星用 JPL《Approximate Positions of the Planets》表 1 的平均轨道根数（适用 1800—2050 年），精度约几分之一度，足够画示意星图
const AU_KM = 149597870.7;
const DAY_MS = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);

// a, e, I, L, 近日点经度 ϖ, 升交点经度 Ω，以及每世纪变化率
const ORBIT_ELEMENTS = {
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
};

const RAD = Math.PI / 180;

function dateToMs(date) {
  return typeof date === "number" ? date : Date.parse(`${date}T00:00:00Z`);
}

function solveKepler(meanAnomaly, e) {
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 12; i++) {
    const delta = (E - e * Math.sin(E) - meanAnomaly) / (1 - e * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < 1e-12) break;
  }
  return E;
}

function elementsAt(key, date) {
  const base = ORBIT_ELEMENTS[key];
  if (!base) throw new Error(`没有 ${key} 的轨道根数`);
  const T = (dateToMs(date) - J2000_MS) / DAY_MS / 36525;
  const [a, e, I, L, peri, node] = base.slice(0, 6).map((value, i) => value + base[i + 6] * T);
  return { a, e, I: I * RAD, L: L * RAD, peri: peri * RAD, node: node * RAD };
}

function positionFromElements({ a, e, I, peri, node }, eccentricAnomaly) {
  const omega = peri - node;
  const xp = a * (Math.cos(eccentricAnomaly) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(eccentricAnomaly);
  const cw = Math.cos(omega), sw = Math.sin(omega);
  const cn = Math.cos(node), sn = Math.sin(node);
  const ci = Math.cos(I), si = Math.sin(I);
  return {
    x: (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
    y: (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
    z: sw * si * xp + cw * si * yp,
  };
}

function planetPosition(key, date) {
  const el = elementsAt(key, date);
  return positionFromElements(el, solveKepler(el.L - el.peri, el.e));
}

// 整圈轨道：按偏近点角均匀取点
function orbitPoints(key, date, count = 180) {
  const el = elementsAt(key, date);
  const points = [];
  for (let i = 0; i <= count; i++) points.push(positionFromElements(el, (i / count) * Math.PI * 2));
  return points;
}

function eclipticLongitude(p) {
  return ((Math.atan2(p.y, p.x) / RAD) % 360 + 360) % 360;
}

function distanceAU(p) {
  return Math.hypot(p.x, p.y, p.z);
}

function headingVector({ longitude, latitude }) {
  const lon = longitude * RAD, lat = latitude * RAD;
  return { x: Math.cos(lat) * Math.cos(lon), y: Math.cos(lat) * Math.sin(lon), z: Math.sin(lat) };
}

// 探测器航迹：发射与每次飞掠时与对应天体重合；最后一次飞掠之后按 NASA 公布的离开方向直线外推，
// 速度取“最后一次飞掠到越过日球层顶”这段的平均值，使越过日期与距离与记录一致
function buildProbeTrack(probeKey) {
  const probe = PROBES[probeKey];
  const anchors = [{ date: probe.launch, body: "earth", label: "发射" }];
  for (const flyby of FLYBYS) {
    if (flyby.probe === probeKey) anchors.push({ date: flyby.closest, body: flyby.planet, label: `飞越${flyby.planetName}` });
  }
  const knots = anchors.map((anchor) => ({ ...anchor, t: dateToMs(anchor.date), p: planetPosition(anchor.body, anchor.date) }));
  const last = knots[knots.length - 1];
  const u = headingVector(probe.heading);
  const target = probe.heliopause.au;
  // 解 |P + s·u| = target，取正根
  const b = 2 * (last.p.x * u.x + last.p.y * u.y + last.p.z * u.z);
  const c = distanceAU(last.p) ** 2 - target ** 2;
  const s = (-b + Math.sqrt(b * b - 4 * c)) / 2;
  const tEnd = dateToMs(probe.heliopause.date);
  return { probeKey, knots, outbound: { from: last, u, speed: s / (tEnd - last.t), tEnd } };
}

function catmullRom(p0, p1, p2, p3, k) {
  const k2 = k * k, k3 = k2 * k;
  const blend = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * k + (2 * a - 5 * b + 4 * c - d) * k2 + (-a + 3 * b - 3 * c + d) * k3);
  return { x: blend(p0.x, p1.x, p2.x, p3.x), y: blend(p0.y, p1.y, p2.y, p3.y), z: blend(p0.z, p1.z, p2.z, p3.z) };
}

function probePosition(track, date) {
  const t = dateToMs(date);
  const { knots, outbound } = track;
  if (t <= knots[0].t) return { ...knots[0].p };
  if (t >= outbound.from.t) {
    const s = outbound.speed * (t - outbound.from.t);
    return { x: outbound.from.p.x + outbound.u.x * s, y: outbound.from.p.y + outbound.u.y * s, z: outbound.from.p.z + outbound.u.z * s };
  }
  let i = 0;
  while (t > knots[i + 1].t) i++;
  const k = (t - knots[i].t) / (knots[i + 1].t - knots[i].t);
  // 首尾补点：起点前取发射点自身，最后一段之后取外推方向上的一点，曲线在飞掠点平滑接上外推直线
  const before = knots[i - 1]?.p ?? knots[i].p;
  const afterKnot = knots[i + 2]?.p;
  const after = afterKnot ?? {
    x: outbound.from.p.x + outbound.u.x * 5,
    y: outbound.from.p.y + outbound.u.y * 5,
    z: outbound.from.p.z + outbound.u.z * 5,
  };
  return catmullRom(before, knots[i].p, knots[i + 1].p, after, k);
}
