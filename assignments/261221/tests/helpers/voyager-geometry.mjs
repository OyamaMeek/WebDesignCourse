import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { Box3, Matrix4, Vector3 } from "three";
import { PROBE_QUATERNION } from "../../src/choreography.js";

// 读取正式使用的旅行者号模型，按 flight.js 的做法以包围盒中心为原点、按天线朝向旋转，
// 返回可见网格的全部顶点和三角形，供取景测试按真实外形计算是否出框和画面占比
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(new URL("../../src/models/voyager.glb", import.meta.url).pathname);

const raw = [];
const triangles = [];
const box = new Box3();
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const world = new Matrix4().fromArray(node.getWorldMatrix());
  for (const prim of mesh.listPrimitives()) {
    const position = prim.getAttribute("POSITION");
    const local = [];
    for (let i = 0; i < position.getCount(); i++) {
      const v = new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(world);
      box.expandByPoint(v);
      local.push(v);
    }
    if (!prim.getMaterial()?.getName()) continue;
    const base = raw.length;
    raw.push(...local);
    const indices = prim.getIndices();
    const count = indices ? indices.getCount() : local.length;
    for (let i = 0; i < count; i += 3) {
      const at = (k) => base + (indices ? indices.getScalar(i + k) : i + k);
      triangles.push([at(0), at(1), at(2)]);
    }
  }
}

const center = box.getCenter(new Vector3());
export const VOYAGER_VERTICES = raw.map((v) => v.clone().sub(center).applyQuaternion(PROBE_QUATERNION));
export const VOYAGER_TRIANGLES = triangles;
export const VOYAGER_DISH_OFFSET = new Vector3(0, 1.5, 0).sub(center).applyQuaternion(PROBE_QUATERNION);

// 在低分辨率网格上光栅化三角形，返回探测器覆盖画面的比例
export function coverage(probePosition, camera, columns = 192) {
  const rows = Math.max(1, Math.round(columns / camera.aspect));
  const filled = new Uint8Array(columns * rows);
  const screen = VOYAGER_VERTICES.map((v) => {
    const p = v.clone().add(probePosition).project(camera);
    return { x: ((p.x + 1) / 2) * columns, y: ((1 - p.y) / 2) * rows, z: p.z };
  });
  for (const [a, b, c] of VOYAGER_TRIANGLES) {
    const A = screen[a], B = screen[b], C = screen[c];
    if (A.z > 1 || B.z > 1 || C.z > 1) continue;
    const area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
    if (area === 0) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(columns - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
    const y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(rows - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B.x - px) * (C.y - py) - (C.x - px) * (B.y - py)) / area;
        const w1 = ((C.x - px) * (A.y - py) - (A.x - px) * (C.y - py)) / area;
        if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) filled[y * columns + x] = 1;
      }
    }
  }
  let n = 0;
  for (const f of filled) n += f;
  return n / filled.length;
}

// 探测器全部顶点投影后的范围（NDC）
export function extent(probePosition, camera) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const p = new Vector3();
  for (const v of VOYAGER_VERTICES) {
    p.copy(v).add(probePosition).project(camera);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}
