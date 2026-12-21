// 在浏览器里解码图片并统计亮度：先缩到 160 列取平均，滤掉单像素星点，再找出明亮区域的范围
export async function imageStats(page, bytes, mime = "image/png") {
  return page.evaluate(async ({ base64, mime }) => {
    const img = new Image();
    img.src = `data:${mime};base64,${base64}`;
    await img.decode();
    const w = 160;
    const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let sum = 0;
    let bright = 0;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        sum += lum;
        if (lum > 0.12) {
          bright++;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
      }
    }
    return {
      mean: sum / (w * h),
      brightFraction: bright / (w * h),
      box: maxX < 0 ? null : { left: minX / w, right: (maxX + 1) / w, top: minY / h, bottom: (maxY + 1) / h },
    };
  }, { base64: Buffer.from(bytes).toString("base64"), mime });
}
