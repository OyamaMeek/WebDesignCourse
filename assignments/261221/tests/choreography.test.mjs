import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import {
  SATURN_RADIUS,
  getScrollPose,
  getIntroPose,
  orbitPose,
  fovForAspect,
} from "../src/choreography.js";
import { VOYAGER_DISH_OFFSET as DISH_OFFSET, coverage, extent } from "./helpers/voyager-geometry.mjs";

const ASPECTS = { desktop: 16 / 9, ultrawide: 2.33, laptop: 1440 / 900, tablet: 4 / 3, square: 1, tabletPortrait: 768 / 1024, phone: 390 / 844 };

function probeExtent(pose, camera) {
  return extent(pose.probe, camera);
}

function cameraFor(pose, aspect) {
  const camera = new PerspectiveCamera(fovForAspect(aspect), aspect, 0.5, 60000);
  camera.position.copy(pose.camera);
  camera.lookAt(pose.target);
  camera.updateMatrixWorld();
  return camera;
}

function ndc(point, camera) {
  const p = point.clone().project(camera);
  const inFront = point.clone().sub(camera.position).dot(camera.getWorldDirection(new Vector3())) > 0;
  return { x: p.x, y: p.y, inFront };
}

function angleBetween(camera, a, b) {
  return a.clone().sub(camera.position).angleTo(b.clone().sub(camera.position));
}

function insideSaturn(point) {
  const polar = SATURN_RADIUS * 0.902;
  return (point.x ** 2 + point.z ** 2) / SATURN_RADIUS ** 2 + point.y ** 2 / polar ** 2 < 1;
}

test("全程探测器在画面内且位于镜头前方，近景段整机不出框", () => {
  for (const [name, aspect] of Object.entries(ASPECTS)) {
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const pose = getScrollPose(p, aspect);
      const camera = cameraFor(pose, aspect);
      const c = ndc(pose.probe, camera);
      assert.ok(c.inFront, `${name} p=${p.toFixed(2)} 探测器在镜头后方`);
      assert.ok(Math.abs(c.x) < 0.85 && Math.abs(c.y) < 0.85, `${name} p=${p.toFixed(2)} 探测器中心出框 (${c.x.toFixed(2)}, ${c.y.toFixed(2)})`);
      if (p <= 0.55) {
        const e = probeExtent(pose, camera);
        assert.ok(e.minX > -1 && e.maxX < 1 && e.minY > -1 && e.maxY < 1,
          `${name} p=${p.toFixed(2)} 机身出框 x[${e.minX.toFixed(2)},${e.maxX.toFixed(2)}] y[${e.minY.toFixed(2)},${e.maxY.toFixed(2)}]`);
      }
    }
  }
});

test("全景机位能看到整艘探测器（含长杆），且占据主要视野", () => {
  for (const [name, aspect] of Object.entries(ASPECTS)) {
    const pose = getScrollPose(0, aspect);
    const e = probeExtent(pose, cameraFor(pose, aspect));
    assert.ok(e.minX > -0.95 && e.maxX < 0.95 && e.minY > -0.95 && e.maxY < 0.95, `${name} 全景时机身出框`);
    assert.ok(Math.max(e.maxX - e.minX, e.maxY - e.minY) > 0.75, `${name} 全景时探测器太小`);
  }
});

// 旅行者号由细长的仪器杆和天线组成，包围盒大而实体少：按真实三角形光栅化，要求机身实际覆盖足够画面。
// 占比按画面短边的正方形计算，宽屏和竖屏用同一标准
test("近景段探测器实体在画面中占据足够面积", () => {
  for (const [name, aspect] of Object.entries(ASPECTS)) {
    for (const [p, min] of [[0, 0.035], [0.2, 0.022], [0.35, 0.015]]) {
      const pose = getScrollPose(p, aspect);
      const share = coverage(pose.probe, cameraFor(pose, aspect)) * Math.max(aspect, 1 / aspect);
      assert.ok(share > min, `${name} p=${p} 探测器只占短边正方形的 ${(share * 100).toFixed(2)}%`);
    }
  }
});

test("相机和探测器始终不穿入土星球体，在环区内时位于环面上方", () => {
  for (let p = 0; p <= 1.0001; p += 0.005) {
    for (const [label, point] of [
      ["相机", getScrollPose(p).camera], ["竖屏相机", getScrollPose(p, ASPECTS.phone).camera], ["探测器", getScrollPose(p).probe]]) {
      assert.ok(!insideSaturn(point), `p=${p.toFixed(3)} ${label}进入土星`);
      const r = Math.hypot(point.x, point.z);
      if (r < 1170) assert.ok(point.y > 10, `p=${p.toFixed(3)} ${label}在环区内贴近环面 y=${point.y.toFixed(1)}`);
    }
  }
});

test("滚动到 35% 时土星出现在探测器后方的画面里", () => {
  const pose = getScrollPose(0.35);
  const camera = cameraFor(pose, ASPECTS.desktop);
  const saturn = new Vector3();
  const toSaturn = saturn.clone().sub(camera.position);
  const saturnAngular = Math.asin(SATURN_RADIUS / toSaturn.length());
  const offAxis = camera.getWorldDirection(new Vector3()).angleTo(toSaturn);
  const halfDiag = Math.atan(Math.hypot(Math.tan((camera.fov * Math.PI) / 360), Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
  assert.ok(offAxis - saturnAngular < halfDiag, "土星不在画面中");
  assert.ok(pose.camera.distanceTo(pose.probe) < toSaturn.length() - SATURN_RADIUS, "探测器没有位于土星前方");
});

test("滚动到 55% 时探测器轮廓落在土星球面前，近侧环带在画面下半部", () => {
  const pose = getScrollPose(0.55);
  const camera = cameraFor(pose, ASPECTS.desktop);
  const saturn = new Vector3();
  const saturnAngular = Math.asin(SATURN_RADIUS / camera.position.distanceTo(saturn));
  assert.ok(angleBetween(camera, pose.probe, saturn) < saturnAngular * 0.9, "探测器没有落在土星球面前");
  const towardCamera = new Vector3(camera.position.x, 0, camera.position.z).normalize();
  const nearRing = towardCamera.multiplyScalar(1150);
  const ring = ndc(nearRing, camera);
  assert.ok(ring.inFront && ring.y < -0.2, `近侧环带不在画面下半部 y=${ring.y.toFixed(2)}`);
});

test("滚动到终点时土星退到画面下缘，探测器远去", () => {
  const pose = getScrollPose(1);
  const camera = cameraFor(pose, ASPECTS.desktop);
  const center = ndc(new Vector3(), camera);
  assert.ok(center.y < -0.9, `土星中心仍在画面中部 y=${center.y.toFixed(2)}`);
  const toSaturn = new Vector3().sub(camera.position);
  const offAxis = camera.getWorldDirection(new Vector3()).angleTo(toSaturn);
  const limbBelowCenter = offAxis - Math.asin(SATURN_RADIUS / toSaturn.length());
  const halfV = (camera.fov * Math.PI) / 360;
  assert.ok(limbBelowCenter < halfV && limbBelowCenter > halfV * 0.6, `土星边缘不在画面下缘 ${limbBelowCenter.toFixed(2)}`);
  assert.ok(pose.camera.distanceTo(pose.probe) > 800, "探测器还没有飞远");
});

test("75% 时相机停下目送，探测器仍可辨认", () => {
  const pose = getScrollPose(0.75);
  const d = pose.camera.distanceTo(pose.probe);
  assert.ok(d > 40 && d < 120, `75% 时相机与探测器距离 ${d.toFixed(0)} 不合适`);
});

test("同一进度得到同一镜头，相邻进度镜头连续", () => {
  for (let p = 0; p <= 0.99; p += 0.01) {
    const a = getScrollPose(p);
    const b = getScrollPose(p);
    assert.ok(a.camera.equals(b.camera) && a.target.equals(b.target), `p=${p} 结果不确定`);
    const next = getScrollPose(p + 0.001);
    assert.ok(a.camera.distanceTo(next.camera) < 15, `p=${p.toFixed(2)} 相机跳变 ${a.camera.distanceTo(next.camera).toFixed(1)}`);
  }
});

test("开场从天线近景开始，结束时与滚动起点完全衔接", () => {
  const start = getIntroPose(0, DISH_OFFSET);
  const dish = start.probe.clone().add(DISH_OFFSET);
  assert.ok(start.camera.distanceTo(dish) < 7, "开场镜头没有贴近天线");
  for (const aspect of Object.values(ASPECTS)) {
    const end = getIntroPose(2.5, DISH_OFFSET, aspect);
    const scroll = getScrollPose(0, aspect);
    assert.ok(end.camera.distanceTo(scroll.camera) < 1e-6 && end.target.distanceTo(scroll.target) < 1e-6, "开场结束时与滚动起点不衔接");
  }
});

test("左右各 25° 绕看时探测器仍在画面中", () => {
  for (const yaw of [-25, 25]) {
    const pose = orbitPose(getScrollPose(0), (yaw * Math.PI) / 180, 0);
    const c = ndc(pose.probe, cameraFor(pose, ASPECTS.desktop));
    assert.ok(Math.abs(c.x) < 0.5 && Math.abs(c.y) < 0.5, `绕看 ${yaw}° 后探测器偏离中心`);
  }
});
