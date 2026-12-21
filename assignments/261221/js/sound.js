// 可选声音：全部由 Web Audio 实时合成，属于艺术化音效，不是探测器记录。默认静音，读者主动开启
const sound = {
  enabled: false,
  context: null,
  master: null,
  ambient: null,
  button: null,
};

function createNoiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  // 简单的一阶低通让白噪声偏“粉”，听起来像远处的无线电底噪
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
    data[i] = last * 3;
  }
  return buffer;
}

function ensureContext() {
  if (sound.context) return sound.context;
  const context = new AudioContext();
  const compressor = context.createDynamicsCompressor();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(compressor).connect(context.destination);
  sound.context = context;
  sound.master = master;
  return context;
}

// 环境声：两条低频正弦构成五度音程，缓慢起伏；再叠一层经过带通的底噪
function startAmbient() {
  if (sound.ambient) return;
  const context = sound.context;
  const bus = context.createGain();
  bus.gain.value = 0.5;
  bus.connect(sound.master);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  filter.connect(bus);

  const nodes = [];
  for (const [frequency, detune, level] of [[55, -4, 0.16], [82.41, 5, 0.1], [110, 2, 0.04]]) {
    const osc = context.createOscillator();
    osc.type = "sine";
    osc.frequency.value = frequency;
    osc.detune.value = detune;
    const gain = context.createGain();
    gain.gain.value = level;
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.05 + Math.random() * 0.04;
    const depth = context.createGain();
    depth.gain.value = level * 0.6;
    lfo.connect(depth).connect(gain.gain);
    osc.connect(gain).connect(filter);
    osc.start();
    lfo.start();
    nodes.push(osc, lfo);
  }

  const noise = context.createBufferSource();
  noise.buffer = createNoiseBuffer(context, 4);
  noise.loop = true;
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 900;
  band.Q.value = 0.7;
  const sweep = context.createOscillator();
  sweep.frequency.value = 0.03;
  const sweepDepth = context.createGain();
  sweepDepth.gain.value = 500;
  sweep.connect(sweepDepth).connect(band.frequency);
  const noiseGain = context.createGain();
  noiseGain.gain.value = 0.035;
  noise.connect(band).connect(noiseGain).connect(bus);
  noise.start();
  sweep.start();
  nodes.push(noise, sweep);
  sound.ambient = { bus, nodes };
}

function setMasterLevel(level, seconds) {
  const now = sound.context.currentTime;
  sound.master.gain.cancelScheduledValues(now);
  sound.master.gain.setValueAtTime(sound.master.gain.value, now);
  sound.master.gain.linearRampToValueAtTime(level, now + seconds);
}

function envelopeTone(frequency, start, duration, level, type = "sine") {
  const context = sound.context;
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(sound.master);
  osc.start(start);
  osc.stop(start + duration + 0.05);
  return osc;
}

function noiseBurst(start, duration, centre, level) {
  const context = sound.context;
  const source = context.createBufferSource();
  source.buffer = createNoiseBuffer(context, duration + 0.1);
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = centre;
  band.Q.value = 2.5;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(level, start + 0.04);
  gain.gain.linearRampToValueAtTime(0.0001, start + duration);
  source.connect(band).connect(gain).connect(sound.master);
  source.start(start);
  source.stop(start + duration + 0.05);
}

// 供各个栏目调用的提示音；静音时直接返回
function playSoundCue(name) {
  if (!sound.enabled || !sound.context || sound.context.state !== "running") return;
  const t = sound.context.currentTime + 0.01;
  if (name === "tap") envelopeTone(1320, t, 0.06, 0.05, "triangle");
  else if (name === "select") {
    envelopeTone(660, t, 0.12, 0.06);
    envelopeTone(990, t + 0.07, 0.16, 0.05);
  } else if (name === "radio") {
    noiseBurst(t, 0.35, 1800, 0.12);
    for (let i = 0; i < 3; i++) envelopeTone(1200, t + 0.38 + i * 0.12, 0.07, 0.05, "square");
  } else if (name === "arrive") {
    envelopeTone(523.25, t, 1.4, 0.07);
    envelopeTone(783.99, t + 0.05, 1.6, 0.05);
  } else if (name === "found") {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => envelopeTone(f, t + i * 0.09, 1.2, 0.06));
  } else throw new Error(`未知的提示音：${name}`);
}

function updateSoundButton() {
  sound.button.setAttribute("aria-pressed", String(sound.enabled));
  sound.button.querySelector(".sound-toggle__text").textContent = sound.enabled ? "声音：开" : "声音：关";
}

async function enableSound() {
  ensureContext();
  await sound.context.resume();
  startAmbient();
  setMasterLevel(0.9, 1.6);
}

function disableSound() {
  if (sound.context) setMasterLevel(0, 0.4);
}

function showSoundNote() {
  if (readSiteState().soundNoteSeen) return;
  writeSiteState({ soundNoteSeen: true });
  const note = document.createElement("div");
  note.className = "resume-toast";
  note.setAttribute("role", "status");
  note.textContent = "已开启声音：环境声、无线电声和按键声都由浏览器实时合成，是艺术化音效，不是探测器的真实记录。";
  document.body.append(note);
  setTimeout(() => note.remove(), 7000);
}

async function handleSoundToggle() {
  sound.enabled = !sound.enabled;
  writeSiteState({ sound: sound.enabled });
  updateSoundButton();
  if (sound.enabled) {
    await enableSound();
    showSoundNote();
    playSoundCue("select");
  } else disableSound();
}

// 读者上次开启过声音：浏览器要求先有一次点击或按键，才能开始播放
function resumeOnFirstGesture() {
  removeEventListener("pointerdown", resumeOnFirstGesture);
  removeEventListener("keydown", resumeOnFirstGesture);
  if (sound.enabled) enableSound();
}

function handleTapFeedback(event) {
  if (event.target.closest(".sound-toggle")) return;
  if (event.target.closest("button, .chip, .btn")) playSoundCue("tap");
}

function initSound() {
  const header = document.querySelector(".site-header .container");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sound-toggle";
  button.title = "环境声与操作音效，浏览器实时合成，不是真实录音";
  button.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M2 10h2l2-5 3 10 3-12 2 7h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sound-toggle__text"></span>';
  header.append(button);
  sound.button = button;
  sound.enabled = readSiteState().sound === true;
  updateSoundButton();
  button.addEventListener("click", handleSoundToggle);
  document.addEventListener("click", handleTapFeedback);
  if (sound.enabled) {
    addEventListener("pointerdown", resumeOnFirstGesture);
    addEventListener("keydown", resumeOnFirstGesture);
  }
}

initSound();
