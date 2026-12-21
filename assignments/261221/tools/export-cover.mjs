import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

// 在同一三维场景的全景机位渲染一帧，导出首屏封面 images/flyby-cover.webp
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const WIDTH = 1600;
const HEIGHT = 900;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT + 200 }, reducedMotion: "reduce" });
  page.on("pageerror", (error) => { throw error; });
  await page.goto(pathToFileURL(resolve("index.html")).href);
  await page.addStyleTag({ content: ".flight__stage { height: 900px !important; } .flight__canvas { transition: none !important; }" });
  await page.click("#flight-open");
  await page.waitForSelector("#flight.is-ready", { timeout: 60000 });
  await page.waitForTimeout(500);
  const png = await page.locator(".flight__canvas").screenshot({ type: "png" });
  const dataUrl = await page.evaluate(async (base64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    return canvas.toDataURL("image/webp", 0.82);
  }, png.toString("base64"));
  if (!dataUrl.startsWith("data:image/webp")) throw new Error("浏览器没有输出 WebP");
  const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
  await writeFile("images/flyby-cover.webp", bytes);
  console.log(`images/flyby-cover.webp: ${bytes.byteLength} 字节`);
} finally {
  await browser.close();
}
