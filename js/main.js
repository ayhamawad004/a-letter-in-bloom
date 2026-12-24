import { LETTER } from "./letter.js";
import { layout, FLOWER_Y } from "./scene.js";
import { createRenderer } from "./gl.js";
import { createPetals } from "./petals.js";
import { createCode } from "./code.js";
import { createSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const canvas = $("scene"), panel = $("code");
const caption = $("caption"), hint = $("hint"), voice = $("voice");
const touchTarget = $("touch"), again = $("again"), soundButton = $("sound");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = matchMedia("(pointer: coarse)").matches;
const FONT = '"Xanh Mono", ui-monospace, Menlo, Consolas, monospace';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = {
  inOut: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - (1 - t) ** 3,
  linear: (t) => t,
};

const START = {
  uWeave: 0, uBeat: 0, uSplit: 0, uFlap: 0, uRise: 0, uTyped: 0, uUndo: 0,
  uGather: 0, uBloom: 0, uSpin: 0, uYaw: 0, uPitch: 0.8, uFade: 1, uTime: 0,
};
const state = { ...START };
const scene = { zoom: 0, drift: 0 };
const view = {
  width: 1, height: 1, ratio: 1, x: 0, y: 0, scale: 100, unit: 100,
  touch: new Float32Array(4), caret: new Float32Array(3), inPanel: () => false,
};
const chars = layout(LETTER.lines);
const sound = createSound();
const petals = createPetals(calm);
let renderer, code, stage, phase = "", quality = 2;

function setPhase(name) {
  phase = name;
  root.dataset.phase = name;
}

/* The story runs on the scene clock, so it waits if the tab is hidden. */

let clock = 0, run = 0;
let tasks = [];

function during(seconds, step) {
  const id = run;
  return new Promise((resolve) => {
    const from = clock;
    tasks.push(() => {
      if (id !== run) return true; // abandoned by a replay
      const t = seconds ? clamp((clock - from) / seconds, 0, 1) : 1;
      step?.(t);
      if (t === 1) resolve();
      return t === 1;
    });
  });
}
const wait = (seconds) => during(seconds);
const tween = (target, key, to, seconds, curve = ease.inOut) => {
  const from = target[key];
  return during(seconds, (t) => { target[key] = from + (to - from) * curve(t); });
};

let answer = null;
function tapped(limit = Infinity) {
  const id = run, from = clock;
  return new Promise((resolve) => {
    let done = false;
    answer = () => { done = true; };
    tasks.push(() => {
      if (id !== run) return true;
      if (!done && clock - from < limit) return false;
      answer = null;
      resolve();
      return true;
    });
  });
}

function say(el, text) {
  el.textContent = text;
  el.classList.toggle("on", Boolean(text));
  place();
}
const hush = (el) => el.classList.remove("on");

function offer(label) {
  touchTarget.setAttribute("aria-label", label);
  touchTarget.hidden = false;
  place();
}

async function typeLetter() {
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], next = chars[i + 1];
    state.uTyped = i + 1;
    view.caret[0] = c.x + c.step * 0.85;
    view.caret[1] = c.y;
    if (calm) continue;
    let pause = 0.05 + Math.random() * 0.035;
    if (/[,.]/.test(c.char)) pause += 0.22;
    if (next && next.line !== c.line) {
      await wait(0.38);
      view.caret[0] = next.x - next.step * 0.4;
      view.caret[1] = next.y;
      pause = next.last ? 0.75 : 0.35;
    }
    await wait(pause);
  }
}

async function story() {
  run++;
  tasks = [];
  Object.assign(state, START, { uTime: state.uTime });
  Object.assign(scene, { zoom: 0, drift: 0 });
  spin.speed = 0;
  view.caret[2] = 0;
  petals.clear();
  code?.reset();
  again.hidden = true;
  hush(hint);
  hush(caption);
  voice.textContent = "";
  setPhase("weaving");

  code?.goTo("the envelope");
  await wait(calm ? 0 : 0.4);
  say(caption, LETTER.greeting);
  await tween(state, "uWeave", 1, calm ? 0.6 : 2.4, ease.linear);

  setPhase("sealed");
  code?.goTo("the seal");
  offer("Break the heart seal and open the letter");
  say(hint, coarse ? "touch the heart to open it" : "click the heart to open it");
  await tapped();

  setPhase("opening");
  touchTarget.hidden = true;
  hush(hint);
  hush(caption);
  sound.start();
  code?.goTo("the letter");
  if (calm) {
    await tween(state, "uFade", 0, 0.4);
    Object.assign(state, { uSplit: 1, uFlap: 1, uRise: 1 });
    await tween(state, "uFade", 1, 0.6);
  } else {
    await tween(state, "uSplit", 0.1, 0.22, ease.out); // the crack
    await wait(0.28);
    tween(state, "uSplit", 1, 1.3, ease.out);
    tween(scene, "drift", 1, 4);
    await wait(0.45);
    await tween(state, "uFlap", 1, 1.05);
    await tween(state, "uRise", 1, 1.35);
  }
  scene.drift = 1;
  await wait(0.35);

  setPhase("writing");
  voice.textContent = LETTER.lines.join(" ");
  await typeLetter();

  setPhase("written");
  await wait(1.6);
  offer("Let the letter become a rose");
  say(hint, coarse ? "now touch the letter" : "now click the letter");
  await tapped(20);

  setPhase("becoming");
  touchTarget.hidden = true;
  view.caret[2] = 0;
  hush(hint);
  hush(caption);
  code?.goTo("letting go");
  if (calm) {
    await tween(state, "uFade", 0, 0.5);
    Object.assign(state, { uUndo: 1, uGather: 1, uBloom: 1 });
    scene.zoom = 1;
    code?.goTo("the bloom");
    await tween(state, "uFade", 1, 0.9);
  } else {
    tween(state, "uSpin", 10.5, 6.6, ease.inOut);
    tween(scene, "zoom", 1, 4.4);
    tween(state, "uUndo", 1, 2.7, ease.linear);
    await wait(2.25);
    await tween(state, "uGather", 1, 3.7, ease.linear);
    setPhase("bud");
    code?.goTo("the bloom");
    await wait(0.8);
    setPhase("blooming");
    sound.bloom();
    tween(state, "uYaw", 0.3, 6.4);
    await tween(state, "uBloom", 1, 5.6);
  }

  setPhase("rose");
  voice.textContent = LETTER.ending;
  say(caption, LETTER.ending);
  code?.goTo("end");
  await wait(1.6);
  for (let i = 1; i <= LETTER.lastLine.length; i++) {
    code?.type(LETTER.lastLine.slice(0, i));
    if (!calm) await wait(0.055);
  }
  say(hint, coarse ? "it turns with your finger" : "drag to turn it");
  again.hidden = false;
}

/* Layout: the scene takes 62% of the screen and its code the other 38%,
   stacked on tall screens and side by side on wide ones. */

function measure() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const box = $("stage").getBoundingClientRect();
  const p = panel.getBoundingClientRect();
  stage = { x: box.left, y: box.top, w: box.width, h: box.height };
  Object.assign(view, {
    width, height,
    ratio: Math.min(window.devicePixelRatio || 1, quality),
    inPanel: (x, y) => x > p.left && x < p.right && y > p.top && y < p.bottom,
  });
  stage.letter = Math.min(stage.w / 3.5, stage.h / 4.9, 230);
  // The rose fits between the caption above it and the hint below.
  stage.top = caption.offsetTop + parseFloat(getComputedStyle(caption).fontSize) * 1.3 + 10;
  stage.rose = Math.min(stage.w / 3.1, (stage.h - stage.top - 48) / 5.05);
  code?.resize();
  frameView();
  place();
}

function frameView() {
  const z = scene.zoom;
  view.scale = view.unit = stage.letter + (stage.rose - stage.letter) * z;
  view.x = stage.x + stage.w / 2;
  const letterY = stage.y + stage.h * 0.5 + state.uRise * stage.letter * 0.18;
  const roseY = stage.y + stage.top + 2.6 * stage.rose;
  view.y = letterY + (roseY - letterY) * z;
}

// Keep the real button, and the hint, exactly over what they refer to.
function place() {
  if (!stage) return;
  const s = stage.letter, cx = stage.w / 2, cy = view.y - stage.y; // relative to #stage
  const open = state.uRise > 0.5;
  const box = open
    ? { x: cx - 1.46 * s, y: cy - 1.88 * s, w: 2.92 * s, h: 1.45 * s }
    : { x: cx - 1.6 * s, y: cy - 1.03 * s, w: 3.2 * s, h: 2.06 * s };
  Object.assign(touchTarget.style, {
    left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`,
  });
  hint.style.left = caption.style.left = `${cx}px`;
  const below = phase === "rose" ? stage.h : cy + (open ? 1.65 : 1.03) * s + 24;
  hint.style.top = `${Math.min(below, stage.h - 22)}px`;
}

/* Touch: letters lean away from the pointer; the rose turns and sheds. */

const pointer = { x: -999, y: -999, force: 0, want: 0, id: null, moved: 0, still: 0 };
const spin = { speed: 0 };

function overFlower(x, y) {
  const fx = view.x, fy = view.y - (FLOWER_Y + 0.55) * view.scale;
  return Math.hypot(x - fx, (y - fy) * 1.2) < 1.4 * view.scale;
}
function shedOne(near) {
  const x = near ? near.x : view.x + (Math.random() - 0.5) * 2 * view.scale;
  const y = near ? near.y : view.y - (FLOWER_Y + 0.35) * view.scale;
  return petals.shed(x, y, view.unit);
}

addEventListener("pointermove", (e) => {
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  if (pointer.id === e.pointerId) {
    pointer.moved += Math.hypot(dx, dy);
    if (phase === "rose") {
      state.uYaw += dx * 0.009;
      spin.speed = clamp(dx * 0.009 * 60, -5, 5);
      state.uPitch = clamp(state.uPitch + dy * 0.004, 0.2, 1.25);
      if (pointer.moved > 30) hush(hint);
    }
  }
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.want = 1;
  pointer.still = 0;
}, { passive: true });

addEventListener("pointerdown", (e) => {
  Object.assign(pointer, { x: e.clientX, y: e.clientY, want: 1, moved: 0 });
  if (e.target === canvas) {
    pointer.id = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
  }
});
function release(e) {
  if (pointer.id === e.pointerId) {
    if (e.type === "pointerup" && pointer.moved < 8 && phase === "rose" && overFlower(e.clientX, e.clientY)) {
      for (let i = 0; i < 3; i++)
        shedOne({ x: e.clientX + (Math.random() - 0.5) * 30, y: e.clientY + (Math.random() - 0.5) * 20 });
      sound.pluck();
    }
    pointer.id = null;
  }
  if (e.pointerType !== "mouse") pointer.want = 0;
}
addEventListener("pointerup", release);
addEventListener("pointercancel", release);
document.addEventListener("pointerleave", () => { pointer.want = 0; });

addEventListener("keydown", (e) => {
  if (phase !== "rose") return;
  const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (turn) {
    spin.speed = turn * 1.6;
    hush(hint);
  }
});

touchTarget.addEventListener("click", () => answer?.());
again.addEventListener("click", () => { sound.stop(); story(); });
soundButton.addEventListener("click", () => {
  const muted = sound.toggle();
  soundButton.textContent = muted ? "sound off" : "sound on";
  soundButton.setAttribute("aria-pressed", String(!muted));
});

/* The loop */

let before = 0, slow = 0, shedAt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - before) / 1000;
  before = now;
  const dt = clamp(real, 0, 0.1);
  clock += dt;
  state.uTime += dt;

  // If the device struggles, draw fewer pixels rather than fewer frames.
  slow = real > 0.03 && real < 0.5 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 45 && quality > 1) {
    quality = quality > 1.5 ? 1.5 : 1;
    slow = 0;
    measure();
  }

  tasks = tasks.filter((task) => !task());

  if (phase === "sealed" && !calm) {
    const t = (state.uTime * 0.95) % 1; // two soft beats, then rest
    state.uBeat = Math.exp(-(((t - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((t - 0.34) / 0.07) ** 2));
  } else state.uBeat *= 1 - Math.min(1, dt * 8);

  if (phase === "writing" || phase === "written")
    view.caret[2] = phase === "writing" || (state.uTime * 1.2) % 1 < 0.55 ? 1 : 0;

  if (phase === "rose") {
    if (pointer.id === null) {
      spin.speed += ((calm ? 0 : 0.1) - spin.speed) * Math.min(1, dt * 1.4);
      state.uYaw += spin.speed * dt;
    }
    if (!calm && state.uTime > shedAt) {
      shedOne();
      shedAt = state.uTime + 2.2 + Math.random() * 2;
    }
  }

  pointer.still += dt;
  if (pointer.still > 1.4 && pointer.id === null) pointer.want = 0; // it settles when you stop
  pointer.force += (pointer.want - pointer.force) * Math.min(1, dt * 7);
  view.touch.set([pointer.x, pointer.y, clamp(view.scale * 0.4, 32, 80), calm ? 0 : pointer.force]);

  frameView();
  petals.step(dt, state.uTime, scene.drift, view);
  code?.step(dt, calm);
  renderer.draw(state, view, petals.data, petals.count, petals.front);
}

async function begin() {
  try {
    await Promise.race([
      document.fonts.load('40px "Xanh Mono"'),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch { /* the fallback monospace is fine */ }
  try {
    renderer = createRenderer(canvas, FONT);
  } catch (error) {
    console.warn(error);
    $("plain-text").textContent = LETTER.lines.join("\n");
    setPhase("plain"); // no WebGL: the words still arrive
    return;
  }
  code = await createCode(panel, $("sheet")).catch(() => null);

  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => renderer.setup());
  new ResizeObserver(measure).observe(canvas);
  measure();
  if (new URLSearchParams(location.search).has("debug")) window.scene = { state, view, sound, petals, canvas };
  story();
  requestAnimationFrame((now) => { before = now; frame(now); });
}
begin();
