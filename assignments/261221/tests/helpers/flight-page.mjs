import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

export const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const siteUrl = (path) => pathToFileURL(resolve(path)).href;

export function launchChrome() {
  return chromium.launch({ executablePath: CHROME, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}

// 用调试构建替换正式脚本，以便验收脚本读取镜头状态；页面其他资源保持原样
export async function routeDebugBundle(page) {
  const body = await readFile(".work/debug/flight.bundle.js");
  await page.route("**/js/flight.bundle.js", (route) => route.fulfill({ body, contentType: "text/javascript" }));
}

// 只截取三维画面：隐藏叠在画布上的页头、标题、字幕和按钮
export async function hideOverlays(page) {
  await page.addStyleTag({ content: ".site-header, .flight__overlay, .flight__progress, .flight__shade { visibility: hidden !important; }" });
}

// 暂停自动运动后，把画面固定到指定滚动进度并重绘一帧
export async function freezeAt(page, progress, yaw = 0) {
  await page.evaluate(({ progress, yaw }) => {
    const { state, markDirty } = window.__flight;
    state.paused = true;
    state.introWeight = 0;
    state.clock = 0;
    state.shownProgress = progress;
    state.progress = progress;
    state.keyYaw = yaw;
    state.dragYaw = 0;
    state.dragPitch = 0;
    markDirty();
  }, { progress, yaw });
  await page.waitForTimeout(150);
}
