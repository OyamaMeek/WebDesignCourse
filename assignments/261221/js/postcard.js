// 星际明信片：按探测器与航程在 canvas 上程序化绘制画面，并由用户主动导出高清 PNG
// 画面全部用代码绘制，不读取图片文件：file:// 下绘入本地图片会让 canvas 无法导出
const POSTCARD_SIZE = { width: 2400, height: 1500 };
const ART_RATIO = 0.58;
const PROBE_COLORS = { v1: "#828fff", v2: "#d6b26a" };

// 同一组探测器与航程总是生成同样的星空，换一组就换一片
function seededRandom(text) {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.codePointAt(0), 16777619);
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };
}

function drawStars(ctx, w, h, random) {
  ctx.fillStyle = "#010102";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const r = random() ** 3 * 2.2 + 0.4;
    ctx.globalAlpha = 0.25 + random() * 0.75;
    ctx.fillStyle = random() > 0.85 ? "#cfd8ff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(random() * w, random() * h, r * (w / 1400), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// 弯月：亮面朝向光源方向，用两个圆相减得到
function drawCrescent(ctx, x, y, r, color, shadowShift) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const gradient = ctx.createRadialGradient(x + r * 0.5, y - r * 0.3, r * 0.1, x, y, r);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.35, color);
  gradient.addColorStop(1, "#0a1020");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = "#010102";
  ctx.beginPath();
  ctx.arc(x - shadowShift * r, y + shadowShift * r * 0.25, r * 1.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBandedPlanet(ctx, x, y, r, bands) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  bands.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(x - r, y - r + (i * 2 * r) / bands.length, 2 * r, (2 * r) / bands.length + 1);
  });
  const shade = ctx.createLinearGradient(x - r, 0, x + r, 0);
  shade.addColorStop(0, "rgba(1,1,2,0.85)");
  shade.addColorStop(0.45, "rgba(1,1,2,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
}

function drawRingEllipse(ctx, x, y, rx, ry, rotation, color, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

const POSTCARD_SCENES = {
  "earth-moon"(ctx, w, h) {
    drawCrescent(ctx, w * 0.42, h * 0.6, h * 0.24, "#5d8fd8", 0.55);
    drawCrescent(ctx, w * 0.7, h * 0.28, h * 0.07, "#9a9a9a", 0.5);
  },
  jupiter(ctx, w, h) {
    drawBandedPlanet(ctx, w * 0.95, h * 0.55, h * 0.62, ["#c9a37a", "#e7d2b0", "#a8774f", "#efe0c4", "#b58a63", "#e3cfae", "#9c6c47", "#dcc4a0"]);
    ctx.fillStyle = "#e8c96a";
    ctx.beginPath();
    ctx.arc(w * 0.3, h * 0.45, h * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(170,190,255,0.55)";
    ctx.lineWidth = h * 0.006;
    ctx.beginPath();
    ctx.arc(w * 0.3, h * 0.43, h * 0.08, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  },
  saturn(ctx, w, h) {
    const x = w * 0.48;
    const y = h * 0.55;
    drawRingEllipse(ctx, x, y, h * 0.5, h * 0.12, -0.32, "rgba(210,190,150,0.55)", h * 0.05);
    drawBandedPlanet(ctx, x, y, h * 0.2, ["#d8c08e", "#c7a970", "#e5d3aa", "#bf9f66", "#dcc79c"]);
    drawRingEllipse(ctx, x, y, h * 0.42, h * 0.1, -0.32, "rgba(240,225,190,0.7)", h * 0.02);
  },
  uranus(ctx, w, h) {
    const x = w * 0.5;
    const y = h * 0.52;
    const glow = ctx.createRadialGradient(x - h * 0.06, y - h * 0.06, h * 0.02, x, y, h * 0.22);
    glow.addColorStop(0, "#d9f4f4");
    glow.addColorStop(1, "#5d9da6");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, h * 0.22, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) drawRingEllipse(ctx, x, y, h * (0.08 + i * 0.012), h * (0.3 + i * 0.03), 0.1, "rgba(20,24,30,0.8)", h * 0.004);
  },
  neptune(ctx, w, h) {
    const x = w * 0.5;
    const y = h * 0.52;
    const body = ctx.createRadialGradient(x - h * 0.08, y - h * 0.1, h * 0.03, x, y, h * 0.3);
    body.addColorStop(0, "#7fb6ff");
    body.addColorStop(1, "#163a8a");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, h * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0d2259";
    ctx.beginPath();
    ctx.ellipse(x - h * 0.06, y - h * 0.02, h * 0.08, h * 0.045, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = h * 0.008;
    ctx.beginPath();
    ctx.ellipse(x - h * 0.05, y + h * 0.035, h * 0.09, h * 0.015, -0.1, 0.2, Math.PI - 0.4);
    ctx.stroke();
  },
  "pale-blue-dot"(ctx, w, h) {
    const bands = [["#3a2a4a", 0.22], ["#4a3b2a", 0.52], ["#2d3a52", 0.78]];
    for (const [color, at] of bands) {
      const gradient = ctx.createLinearGradient(w * at - w * 0.06, 0, w * at + w * 0.06, 0);
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(0.5, color);
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.translate(w * at, h / 2);
      ctx.rotate(0.12);
      ctx.translate(-w * at, -h / 2);
      ctx.fillStyle = gradient;
      ctx.fillRect(w * at - w * 0.06, -h * 0.2, w * 0.12, h * 1.4);
      ctx.restore();
    }
    ctx.fillStyle = "#c4e2ff";
    ctx.shadowColor = "#7fb2ff";
    ctx.shadowBlur = h * 0.02;
    ctx.beginPath();
    ctx.arc(w * 0.53, h * 0.52, h * 0.006, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  },
};

// 探测器的航迹：1 号实线、2 号虚线，与全站航线图一致
function drawProbeTrack(ctx, w, h, probe, random) {
  ctx.save();
  ctx.strokeStyle = PROBE_COLORS[probe];
  ctx.lineWidth = h * 0.004;
  ctx.setLineDash(probe === "v2" ? [h * 0.02, h * 0.014] : []);
  ctx.globalAlpha = 0.9;
  const startY = h * (0.85 + random() * 0.08);
  ctx.beginPath();
  ctx.moveTo(-10, startY);
  ctx.bezierCurveTo(w * 0.3, startY - h * 0.05, w * 0.55, h * 0.25, w + 10, probe === "v1" ? h * 0.06 : h * 0.3);
  ctx.stroke();
  ctx.restore();
}

function drawPostcardArt(ctx, w, h, probe, topic) {
  const scene = POSTCARD_SCENES[topic];
  if (!scene || !PROBE_COLORS[probe]) throw new Error(`没有这组明信片画面：${probe} ${topic}`);
  const random = seededRandom(`${probe}:${topic}`);
  drawStars(ctx, w, h, random);
  scene(ctx, w, h);
  drawProbeTrack(ctx, w, h, probe, random);
}

function renderPostcardArt(probe, topic) {
  const canvas = document.getElementById("postcard-art");
  drawPostcardArt(canvas.getContext("2d"), canvas.width, canvas.height, probe, topic);
  canvas.dataset.probe = probe;
  canvas.dataset.topic = topic;
}

// 中文按字换行；英文单词不拆开
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const token of paragraph.match(/[A-Za-z0-9'’.,!?-]+|\s|./gu) ?? []) {
      if (ctx.measureText(line + token).width > maxWidth && line) {
        lines.push(line.trimEnd());
        line = token.trimStart();
      } else {
        line += token;
      }
    }
    lines.push(line);
  }
  return lines;
}

function readPostcard() {
  const art = document.getElementById("postcard-art");
  return {
    probe: art.dataset.probe,
    topic: art.dataset.topic,
    to: document.getElementById("postcard-to").textContent,
    route: document.getElementById("postcard-topic").textContent,
    body: document.getElementById("postcard-body").textContent,
    sender: document.getElementById("postcard-sender").textContent,
    email: document.getElementById("postcard-email")?.textContent.trim() ?? "",
    date: document.getElementById("postcard-date").textContent,
    stamp: document.getElementById("postcard-stamp").style.color || "#828fff",
  };
}

function renderPostcardImage(card) {
  const { width: W, height: H } = POSTCARD_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const artW = Math.round(W * ART_RATIO);
  drawPostcardArt(ctx, artW, H, card.probe, card.topic);

  ctx.fillStyle = "#0f1011";
  ctx.fillRect(artW, 0, W - artW, H);
  ctx.strokeStyle = "#34343a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(artW, 0);
  ctx.lineTo(artW, H);
  ctx.stroke();

  const pad = 90;
  const x = artW + pad;
  const textWidth = W - artW - pad * 2;
  const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", serif';
  const sans = '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

  // 邮戳：用户选的颜色，双线圆圈
  const sx = W - pad - 110;
  const sy = pad + 110;
  ctx.save();
  ctx.strokeStyle = card.stamp;
  ctx.fillStyle = card.stamp;
  ctx.lineWidth = 5;
  ctx.translate(sx, sy);
  ctx.rotate(-0.2);
  ctx.beginPath();
  ctx.arc(0, 0, 105, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = `600 30px ${sans}`;
  ctx.fillText("深空来信", 0, -10);
  ctx.font = `24px ${sans}`;
  ctx.fillText(card.date, 0, 30);
  ctx.restore();

  ctx.fillStyle = "#8a8f98";
  ctx.font = `30px ${sans}`;
  ctx.fillText(`收信人：${card.to}`, x, pad + 40);
  ctx.fillText(`航程：${card.route}`, x, pad + 90);

  ctx.fillStyle = "#f7f8f8";
  ctx.font = `46px ${serif}`;
  const lines = wrapText(ctx, card.body, textWidth);
  let y = pad + 300;
  for (const line of lines.slice(0, 13)) {
    ctx.fillText(line, x, y);
    y += 68;
  }

  ctx.textAlign = "right";
  if (card.email) {
    ctx.font = `40px ${serif}`;
    ctx.fillText(`—— ${card.sender}`, W - pad, H - pad - 102);
    ctx.fillStyle = "#8a8f98";
    ctx.font = `28px ${sans}`;
    ctx.fillText(card.email, W - pad, H - pad - 48);
    ctx.fillText(card.date, W - pad, H - pad);
  } else {
    ctx.font = `40px ${serif}`;
    ctx.fillText(`—— ${card.sender}`, W - pad, H - pad - 60);
    ctx.fillStyle = "#8a8f98";
    ctx.font = `28px ${sans}`;
    ctx.fillText(card.date, W - pad, H - pad);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(247,248,248,0.6)";
  ctx.font = `26px ${sans}`;
  ctx.fillText("深空来信 · 画面为程序绘制的示意图", pad * 0.6, H - pad * 0.6);
  return canvas;
}

function handlePostcardDownload() {
  const card = readPostcard();
  const status = document.getElementById("postcard-download-msg");
  renderPostcardImage(card).toBlob((blob) => {
    if (!blob) {
      status.textContent = "浏览器没能生成图片，请换用最新版 Chrome、Edge 或 Safari 再试。";
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `深空来信-${card.probe}-${card.topic}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `已在本机生成 ${POSTCARD_SIZE.width} × ${POSTCARD_SIZE.height} 像素的 PNG，由浏览器直接保存，没有上传。`;
  }, "image/png");
}

document.getElementById("postcard-download")?.addEventListener("click", handlePostcardDownload);
