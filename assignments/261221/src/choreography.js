import { CatmullRomCurve3, MathUtils, Quaternion, Vector3 } from "three";

// 场景坐标：土星在原点，赤道半径 500，环面为 XZ 平面（与 NASA 模型自身坐标一致）
export const SATURN_RADIUS = 500;
export const SUN_DIR = new Vector3(0.55, 0.22, 0.8).normalize();
const UP = new Vector3(0, 1, 0);

// 旅行者号模型中 +Y 是碟形天线的朝向；让天线始终朝向太阳与地球所在的一侧
export const PROBE_QUATERNION = new Quaternion().setFromUnitVectors(UP, SUN_DIR);

const PROBE_POINTS = [
  new Vector3(1150, 90, 2000),
  new Vector3(900, 60, 1560),
  new Vector3(660, 40, 1130),
  new Vector3(400, 160, 650),
  new Vector3(-60, 900, -150),
];
export const KEY_PROGRESS = [0, 0.35, 0.55, 0.75, 1];

const HEADING = PROBE_POINTS[2].clone().sub(PROBE_POINTS[0]).normalize();
const SIDE = new Vector3().crossVectors(HEADING, UP).normalize();

function along(heading, up, side) {
  return new Vector3().addScaledVector(HEADING, heading).addScaledVector(UP, up).addScaledVector(SIDE, side);
}

// 前四个关键点：相机与注视点相对探测器的偏移。0%：天线侧上方，仪器长杆朝远处缩短，机身占满画面；
// 35%：绕到机身后方，朝航向看见土星；55%：贴着环面从后方看探测器掠过土星球面；75%：落在后方目送它爬升
const CAMERA_OFFSETS = [along(-3.5, 9.6, 14), along(-21.6, 3.6, 9.6), along(-28, 1.5, -2), along(-70, -20, -10)];
const TARGET_OFFSETS = [along(1.75, 0.9, -0.2), along(5, 0, 0), along(40, 0, 0), along(0, 0, 0)];

// 终点：相机基本停在 75% 的位置，抬头望着探测器向北飞离，土星退到画面下缘
const FINAL_CAMERA = PROBE_POINTS[3].clone().add(CAMERA_OFFSETS[3]).add(new Vector3(10, 10, 20));
const FINAL_TARGET = PROBE_POINTS[4].clone().add(new Vector3(0, 300, 0));

const probeCurve = new CatmullRomCurve3(PROBE_POINTS, false, "centripetal");
const cameraOffsetCurve = new CatmullRomCurve3(
  [...CAMERA_OFFSETS, FINAL_CAMERA.clone().sub(PROBE_POINTS[4])], false, "centripetal");
const targetOffsetCurve = new CatmullRomCurve3(
  [...TARGET_OFFSETS, FINAL_TARGET.clone().sub(PROBE_POINTS[4])], false, "centripetal");
const cameraCurve = new CatmullRomCurve3(
  [...CAMERA_OFFSETS.map((o, i) => PROBE_POINTS[i].clone().add(o)), FINAL_CAMERA], false, "centripetal");
const targetCurve = new CatmullRomCurve3(
  [...TARGET_OFFSETS.map((o, i) => PROBE_POINTS[i].clone().add(o)), FINAL_TARGET], false, "centripetal");

// 把滚动进度换算成样条参数：每个关键进度正好落在对应的样条控制点上
function curveParam(progress) {
  const p = MathUtils.clamp(progress, 0, 1);
  let i = 0;
  while (i < KEY_PROGRESS.length - 2 && p > KEY_PROGRESS[i + 1]) i++;
  const local = (p - KEY_PROGRESS[i]) / (KEY_PROGRESS[i + 1] - KEY_PROGRESS[i]);
  return (i + local) / (KEY_PROGRESS.length - 1);
}

// 前段相机跟着探测器走（按相对偏移插值），后段相机停下目送（按绝对位置插值）
export function getScrollPose(progress, aspect = 16 / 9) {
  const s = curveParam(progress);
  const probe = probeCurve.getPoint(s);
  const follow = MathUtils.smoothstep(progress, 0.6, 0.85);
  const offset = cameraOffsetCurve.getPoint(s).multiplyScalar(dollyForAspect(aspect));
  const camera = probe.clone().add(offset).lerp(cameraCurve.getPoint(s), follow);
  const target = probe.clone().add(targetOffsetCurve.getPoint(s)).lerp(targetCurve.getPoint(s), follow);
  return { probe, camera, target };
}

// 宽屏用 45° 竖直视角；画面变窄时先加大视角，保证水平半视角的正切不小于 0.5，
// 竖直视角最多 80°，超出部分由 dollyForAspect 把相机后拉补足
const MIN_TAN_HALF_H = 0.55;
const MAX_HALF_V = MathUtils.degToRad(40);

export function fovForAspect(aspect) {
  const halfV = Math.min(Math.atan(Math.max(Math.tan(MathUtils.degToRad(22.5)), MIN_TAN_HALF_H / aspect)), MAX_HALF_V);
  return MathUtils.radToDeg(2 * halfV);
}

export function dollyForAspect(aspect) {
  const tanHalfH = Math.tan(MathUtils.degToRad(fovForAspect(aspect) / 2)) * aspect;
  return Math.max(1, MIN_TAN_HALF_H / tanHalfH);
}

export const INTRO_SECONDS = 2.5;

// 开场：镜头从天线边缘的近景沿机身后拉到全景，探测器同时沿航向向前飞
export function getIntroPose(elapsed, dishOffset, aspect = 16 / 9) {
  const e = MathUtils.smootherstep(MathUtils.clamp(elapsed / INTRO_SECONDS, 0, 1), 0, 1);
  const end = getScrollPose(0, aspect);
  const probe = end.probe.clone().addScaledVector(HEADING, -22 * (1 - e));
  const dish = probe.clone().add(dishOffset);
  const nearCamera = dish.clone().addScaledVector(SIDE, 4.5).addScaledVector(UP, 0.8).addScaledVector(HEADING, 2.5);
  const farCamera = end.camera.clone().sub(end.probe).add(probe);
  const farTarget = end.target.clone().sub(end.probe).add(probe);
  return {
    probe,
    camera: nearCamera.lerp(farCamera, e),
    target: dish.lerp(farTarget, e),
  };
}

// 停留时的缓慢漂移：探测器沿航向前后移动，镜头只跟随七成，形成轻微视差
export function getDrift(seconds) {
  const along = Math.sin(seconds * 0.35) * 1.2;
  const yaw = Math.sin(seconds * 0.21) * MathUtils.degToRad(3);
  return {
    probe: HEADING.clone().multiplyScalar(along),
    camera: HEADING.clone().multiplyScalar(along * 0.7),
    yaw,
  };
}

export function blendPose(a, b, t) {
  return {
    probe: a.probe.clone().lerp(b.probe, t),
    camera: a.camera.clone().lerp(b.camera, t),
    target: a.target.clone().lerp(b.target, t),
  };
}

// 绕探测器转动观察角：相机和注视点一起绕过探测器中心的竖直轴旋转
export function orbitPose(pose, yaw, pitch) {
  const pivot = pose.probe;
  const rotate = (point) => {
    const v = point.clone().sub(pivot);
    v.applyAxisAngle(UP, yaw);
    const right = new Vector3().crossVectors(v, UP).normalize();
    if (right.lengthSq() > 0) v.applyAxisAngle(right, pitch);
    return v.add(pivot);
  };
  return { probe: pose.probe, camera: rotate(pose.camera), target: rotate(pose.target) };
}
