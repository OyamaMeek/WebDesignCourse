import {
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import voyagerBytes from "./models/voyager.glb";
import saturnBytes from "./models/saturn.glb";

// 首页的飞掠与三维拆解共用同一份解析结果：模型字节只解析一次，两处场景各自克隆节点（几何体与材质共享）
const loader = new GLTFLoader();
let voyagerPromise = null;
let saturnPromise = null;

function parseModel(bytes) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return loader.parseAsync(buffer, "");
}

function prepareVoyagerMaterials(gltf) {
  gltf.scene.traverse((child) => {
    if (!child.isMesh) return;
    // 模型根节点自带一个没有材质的方块辅助网格，不属于探测器外形；只隐藏它本身，保留子节点
    if (!child.material.map && child.material.name === "") {
      child.material = new MeshBasicMaterial({ visible: false });
      return;
    }
    // 金色隔热层与铝结构：适度提高金属度，让日光沿机身移动时出现高光
    if (child.material.name === "tex_01") {
      child.material.metalness = 0.55;
      child.material.roughness = 0.38;
    }
    child.material.envMapIntensity = 1.2;
  });
  return gltf;
}

export function loadVoyager() {
  voyagerPromise ??= parseModel(voyagerBytes).then(prepareVoyagerMaterials);
  return voyagerPromise;
}

export function loadSaturn() {
  saturnPromise ??= parseModel(saturnBytes);
  return saturnPromise;
}

// 太空里没有天空光：用黑色背景加一个小而亮的“太阳”生成环境贴图，只为金属表面提供高光
export function createEnvironment(renderer, sunDir) {
  const envScene = new Scene();
  envScene.add(new Mesh(new SphereGeometry(100, 32, 16), new MeshBasicMaterial({ color: 0x020203, side: BackSide })));
  const sun = new Mesh(new SphereGeometry(6, 16, 8), new MeshBasicMaterial({ color: new Color(40, 36, 30) }));
  sun.position.copy(sunDir).multiplyScalar(80);
  envScene.add(sun);
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(envScene, 0.02).texture;
  pmrem.dispose();
  return texture;
}

export function createStars(count, radius) {
  const positions = [];
  const colors = [];
  const v = new Vector3();
  for (let i = 0; i < count; i++) {
    v.randomDirection().multiplyScalar(radius);
    positions.push(v.x, v.y, v.z);
    const b = 0.35 + Math.random() ** 3 * 0.65;
    colors.push(b, b, b * (0.92 + Math.random() * 0.12));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return new Points(geometry, new PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
}
