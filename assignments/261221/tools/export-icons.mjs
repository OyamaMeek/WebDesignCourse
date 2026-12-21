import sharp from "sharp";

// 由 images/favicon.svg 导出浏览器标签页与主屏幕使用的位图图标
const source = "images/favicon.svg";
const sizes = [
  ["images/favicon-32.png", 32],
  ["images/apple-touch-icon.png", 180],
  ["images/icon-512.png", 512],
];

for (const [file, size] of sizes) {
  await sharp(source, { density: (72 * size) / 64 }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
  const meta = await sharp(file).metadata();
  if (meta.width !== size || meta.height !== size) throw new Error(`${file} 尺寸错误：${meta.width}×${meta.height}`);
  console.log(`${file} ${size}×${size}`);
}
