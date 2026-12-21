import { readFile, writeFile, mkdir } from "node:fs/promises";
import { NodeIO } from "@gltf-transform/core";
import { KHRDracoMeshCompression, EXTTextureWebP } from "@gltf-transform/extensions";
import draco3d from "draco3dgltf";
import validator from "gltf-validator";

const SOURCES = [
  { from: ".work/raw/Voyager Probe (B).glb", to: "src/models/voyager.glb" },
  { from: ".work/raw/Saturn_1_120536.glb", to: "src/models/saturn.glb" },
];

const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression, EXTTextureWebP])
  .registerDependencies({ "draco3d.decoder": await draco3d.createDecoderModule() });

async function prepareModel({ from, to }) {
  const document = await io.read(from);
  for (const extension of document.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === KHRDracoMeshCompression.EXTENSION_NAME) extension.dispose();
  }
  const bytes = await io.writeBinary(document);
  await mkdir("src/models", { recursive: true });
  await writeFile(to, bytes);

  const report = await validator.validateBytes(new Uint8Array(await readFile(to)), {
    externalResourceFunction: (uri) => Promise.reject(new Error(`模型引用了外部文件 ${uri}`)),
  });
  const { numErrors, numWarnings } = report.issues;
  const used = document.getRoot().listExtensionsUsed().map((ext) => ext.extensionName);
  console.log(`${to}: ${bytes.byteLength} 字节，扩展 [${used.join(", ")}]，校验错误 ${numErrors}，警告 ${numWarnings}`);
  if (numErrors > 0) {
    for (const issue of report.issues.messages.filter((m) => m.severity === 0)) console.error(issue);
    throw new Error(`${to} 未通过 glTF Validator`);
  }
}

for (const source of SOURCES) await prepareModel(source);
