import { LETTER } from "./letter.js";

const { PI, sin, cos, exp, abs, sqrt } = Math;
const { min, max, floor, random } = Math;
const TAU = PI * 2;

const W = 3.2, H = 2.06; // the envelope
const CELL = [0.03, 0.046]; // one typed letter

export const HINGE = H / 2;
export const TIP = -0.14;

// the envelope, the paper and the rose are
// all woven from the words of the letter
const words = LETTER.lines.join("");
const thread = words.toLowerCase();
const spell = (s, i) => {
  const t = s.replace(/[^\p{L}\p{N}]/gu, "");
  return t ? t[i % t.length] : "o";
};

const BACK = 0, FRONT = 1, FLAP = 2;
const SHEET = 3, HEART = 4, INK = 5;
export const CARET = 6;

function weave(w, h, cell, each) {
  const [dx, dy] = cell;
  const cols = floor(w / dx);
  const rows = floor(h / dy);
  let i = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * dx - w / 2;
      const y = h / 2 - (r + 0.5) * dy;
      each(x, y, i++);
    }
}

// ---- the envelope

function envelope(add) {
  const crease = (d) => 1 - 0.6 * exp(-d * d * 900);

  weave(W, H, CELL, (x, y, i) => {
    const char = spell(thread, i);
    const grain = 0.8 + 0.2 * random();

    // folds run from each corner to the middle
    const fold = (H / W) * abs(x);
    const low = crease(y + fold - 0.12);
    const arch = crease(y - 0.02 + x * x * 0.8);
    const near = abs(x) < 0.5 ? arch : 1;
    const light = 0.74 + 0.14 * (y / H);
    const shade = light * low * near * grain;
    add(FRONT, x, y, 0.05, char, shade);
    add(BACK, x, y, -0.05, char, 0.24 * grain);

    const k = (y - TIP) / (HINGE - TIP);
    const edge = k * (W / 2) - abs(x);
    if (edge < 0) return;
    const lip = 1 - 0.75 * exp(-edge * 24);
    add(FLAP, x, y, 0.06, char, 1.05 * lip * grain);
  });
}

// ---- the seal

const HEART_Y = -0.1;

function heart(add) {
  weave(0.88, 0.96, [0.02, 0.031], (x, y, i) => {
    const u = x * 2.9;
    const v = y * 2.6 + 0.08;
    const q = u * u + v * v - 1;
    const f = q * q * q - u * u * v * v * v;
    if (f > 0) return;

    // puffed like warm wax, lit from above
    const puff = sqrt(min(1, -f));
    const gleam = exp(
      -((u + 0.45) ** 2 + (v - 0.5) ** 2) * 7
    );
    const shade = 0.3 + 0.4 * puff + 0.6 * gleam;
    const z = 0.1 + puff * 0.12;
    const char = spell(LETTER.name, i);
    add(HEART, x, y + HEART_Y, z, char, shade);
  });
}

// ---- the letter

const COLUMNS = 34; // longer lines wrap here
const LEADING = 0.215;

const graphemes = (s) =>
  Intl.Segmenter
    ? [...new Intl.Segmenter().segment(s)].map((g) => g.segment)
    : [...s.replace(/\uFE0F/g, "")];

function wrap(line) {
  const rows = [[]];
  for (const word of line.split(/\s+/).map(graphemes)) {
    let row = rows[rows.length - 1];
    if (row.length && row.length + 1 + word.length > COLUMNS)
      rows.push((row = []));
    if (row.length) row.push(" ");
    row.push(...word);
  }
  return rows;
}

const paragraphs = LETTER.lines.map(wrap);
const long = paragraphs.some((p) => p.length > 1);
const rowCount = paragraphs.flat().length;
// short letters are set like a verse, long ones like a page
const leading = long ? LEADING : 1.42 / (rowCount + 1);
const spaces = long ? 0.55 * (paragraphs.length - 1) : 0;
const shown = long
  ? max(1.47, (rowCount - 1 + spaces) * leading + 0.62)
  : 1.47;

// the page grows with the letter; the foot stays in the envelope
export const PAPER = { w: 2.92, h: shown + 0.53, shown };
const FOOT = -1;

export function layout() {
  const longest = max(26, ...paragraphs.flat().map((r) => r.length));
  const step = (PAPER.w * 0.86) / longest;
  const out = [];
  let row = 0;
  let y = FOOT + PAPER.h - (long ? 0.33 : leading);
  paragraphs.forEach((rows, n) => {
    for (const chars of rows) {
      const width = long ? longest : chars.length;
      const left = (-(width - 1) * step) / 2;
      const last = n === paragraphs.length - 1;
      chars.forEach((char, i) =>
        out.push({ char, x: left + i * step, y, step, last, line: row, part: n }));
      row++;
      y -= leading;
    }
    if (long) y -= leading * 0.55;
  });
  return out;
}

function paper(add) {
  const { w, h } = PAPER;
  weave(w, h, CELL, (x, v, i) => {
    const y = v + h / 2 + FOOT;
    const rx = w / 2 - abs(x) - 0.09;
    const ry = h / 2 - abs(v) - 0.09;
    const onX = abs(rx) < CELL[0] / 2 && ry > -0.02;
    const onY = abs(ry) < CELL[1] / 2 && rx > -0.02;
    const rule = onX || onY ? 0.84 : 1;
    const shade = rule * (0.96 + 0.04 * random());
    add(SHEET, x, y, 0, spell(thread, i), shade);
  });
}

// ---- the rose

const STEM = 3.55;
export const FLOWER_Y = 1.12;

const bend = (y) => [
  0.13 * sin((y + 2.4) * 0.9),
  0.06 * sin(y * 1.1),
];

function petals(grow) {
  const from = -1.2 * PI, to = 15 * PI;
  for (let t = from; t < to; ) {
    const phi = (PI / 2) * exp(-t / (8 * PI));
    const wide = max(0.3, sin(phi));
    for (let r = 1; r > 0.06; r -= 0.036)
      if (random() < r * 1.5) grow.petal(r, t);
    t += 0.03 / wide;
  }
}

function stem(grow) {
  const base = FLOWER_Y - STEM;
  for (let s = 0; s < STEM; s += 0.034) {
    const y = base + s;
    const [bx, bz] = bend(y);
    const top = max(0, s - STEM + 0.16);
    const r = 0.066 - 0.006 * (s / STEM) + top * 0.4;
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * TAU + s * 3;
      const lit = 0.55 + 0.45 * cos(a - 2.2);
      const x = bx + r * cos(a);
      grow.green(x, y, bz + r * sin(a), lit * 0.75);
    }
  }
}

function leaf(grow, y0, angle, reach, size, lift) {
  const [bx, bz] = bend(y0);
  const ca = cos(angle), sa = sin(angle);
  const place = (along, side, up, lit) => {
    const x = along * ca - side * sa;
    const z = along * sa + side * ca;
    grow.green(bx + x, y0 + up, bz + z, lit);
  };
  for (let d = 0; d < reach; d += 0.02)
    place(d, 0, d * lift, 0.6);

  for (let v = 0; v <= 1; v += 0.032 / size) {
    const tooth = 1 + 0.07 * sin(v * 60);
    const half = 0.36 * sin(PI * v ** 0.8) * tooth;
    for (let u = -half; u <= half; u += 0.026 / size) {
      const vein = abs(sin((v - abs(u) * 0.7) * 26));
      const rib = abs(u) < 0.02 ? 0.35 : 1;
      const lit = (0.4 + 0.45 * vein) * rib;
      const arc = 0.42 * sin(v * 2.4) - 0.2 * v;
      const cup = arc + abs(u) * 0.35;
      const up = reach * lift + (cup + u) * size;
      place(reach + v * size, u * size * 0.5, up, lit);
    }
  }
}

function foliage(grow) {
  leaf(grow, -0.55, 3.0, 0.3, 0.72, 0.1);
  leaf(grow, -0.52, 3.6, 0.2, 0.5, 1.2);
  leaf(grow, -0.6, 2.4, 0.16, 0.42, -0.7);
  leaf(grow, -1.15, 0.15, 0.3, 0.74, -0.1);
  leaf(grow, -1.12, -0.5, 0.2, 0.52, 1.1);
  leaf(grow, -1.2, 0.8, 0.14, 0.4, -0.8);
  for (let k = 0; k < 5; k++) // sepals
    leaf(grow, FLOWER_Y - 0.03, k * 1.257, 0, 0.42, 0);
}

// ---- every letter, twice: where it is
// now, and what it is going to become

export function compose() {
  const letters = [], ink = [], rose = [];
  const add = (kind, x, y, z, char, shade) =>
    letters.push({ kind, x, y, z, char, shade });

  envelope(add);
  paper(add);
  heart(add);
  layout().forEach((c, i) => {
    if (c.char === " ") return;
    ink.push({
      ...c, kind: INK, z: 0.01, order: i,
      shade: c.last ? 1 : 0, size: min(0.2, c.step * 1.95),
    });
  });

  petals({
    petal: (r, t) => rose.push([r, t, 0, 0, 1]),
  });
  const green = (x, y, z, lit) =>
    rose.push([x, y, z, 1, lit]);
  stem({ green });
  foliage({ green });

  for (const list of [letters, rose])
    for (let i = list.length - 1; i > 0; i--) {
      const j = floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  return { letters, ink, rose };
}

export const MOTION = `
attribute vec4 aFrom;  // x, y, z, what it is
attribute vec4 aLook;  // glyph, shade, seed, size
attribute vec4 aTo;    // where it blooms
attribute vec2 aMore;  // light, typing order

uniform vec4 uView;    // centre and half screen
uniform float uScale, uRatio, uGlow, uTime;
uniform float uWeave, uBeat, uSplit, uFlap;
uniform float uRise, uTyped, uUndo, uGather;
uniform float uBloom, uSpin, uYaw, uPitch, uFade;
uniform vec4 uTouch;   // x, y, radius, strength
uniform vec3 uCaret;

varying vec3 vInk, vBase;
varying vec2 vCell;
varying float vSolid, vAlpha;

const float PI = 3.14159265;
const float PAGE = ${PAPER.h.toFixed(4)};

mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
float hash(float n) {
  return fract(sin(n * 91.345) * 47453.5453);
}

// ---- breaking the seal

vec3 sealed(vec3 p, float kind) {
  float drop = -0.62 * uRise;
  if (kind == 4.0) {
    float zig = 0.035 * sin(p.y * 38.0);
    float side = p.x + zig < 0.0 ? -1.0 : 1.0;
    vec2 q = p.xy - vec2(0.0, -0.1);
    q *= 1.0 + uBeat * 0.07;
    q = turn(-side * uSplit * 0.3) * q;
    q.x += side * uSplit * 0.52;
    q.y -= uSplit * uSplit * 0.16;
    return vec3(q + vec2(0.0, -0.1), p.z);
  }
  if (kind == 2.0) {
    float a = uFlap * PI;
    float d = 1.03 - p.y;
    p.y = 1.03 - d * cos(a);
    p.z = mix(0.06, -0.07, uFlap) + d * sin(a);
  }
  if (kind == 6.0) p.xy = uCaret.xy;
  if (kind == 3.0 || kind >= 5.0) {
    // folded inside the envelope, it opens as it rises
    p.y = (p.y + 1.0) * mix(2.0 / PAGE, 1.0, uRise) - 1.0;
    p.y += 1.5 * uRise;
  }
  p.y += drop;
  return p;
}

// ---- letting go: three ribbons, turning

vec3 ribbon(vec3 p, float seed) {
  float band = floor(seed * 3.0);
  float r1 = hash(seed + 1.7);
  float r2 = hash(seed + 5.1);
  float r3 = hash(seed + 9.4);
  float wide = (r1 + r2 + r3 - 1.5) * 0.62;
  float a = band * 2.0 * PI / 3.0 + wide + uSpin;
  float loose = step(0.9, r2) * r1;
  float r = 0.95 + 0.12 * r3 + loose * 0.9;
  r *= 1.0 - 0.55 * uGather;
  float y = p.y * 0.85 + (r1 - 0.5) * 0.7;
  return vec3(cos(a) * r, y, sin(a) * r);
}

// ---- the bloom

// one continuous surface: a single strip that
// winds eight times and folds itself into petals
vec3 rose(float r, float t, float open) {
  float outer = (47.13 - t) / 53.41;
  float b = open * 1.7 - (1.0 - outer) * 0.7;
  b = smoothstep(0.0, 1.0, clamp(b, 0.0, 1.0));

  float phi = PI / 2.0 * exp(-t / (8.0 * PI));
  phi *= mix(0.42, 0.94, b);
  float f = 1.0 - mod(3.6 * t, 2.0 * PI) / PI;
  float e = 1.25 * f * f - 0.25;
  float edge = 1.0 - 0.5 * e * e;
  float k = 1.27689 * r - 1.0;
  float y = 1.95653 * r * r * k * k * sin(phi);
  float R = edge * (r * sin(phi) + y * cos(phi));
  float h = edge * (r * cos(phi) - y * sin(phi));

  // before it opens, it holds itself closed
  float hug = sin(PI * (0.08 + 0.84 * r));
  float bud = 0.36 * (0.3 + 0.7 * outer) * hug;
  R = mix(bud, R, b);
  h = mix(r * (0.8 + 0.12 * edge), h, b);
  return vec3(R * sin(t), h, R * cos(t));
}

void main() {
  float kind = aFrom.w, seed = aLook.z;
  bool written = kind >= 5.0;

  vec3 from = sealed(aFrom.xyz, kind);
  float wait = min(0.42, 0.23 * abs(from.y - 0.35));
  wait += 0.22 * hash(seed + 3.0);
  float a = clamp(uUndo * 1.65 - wait, 0.0, 1.0);
  a = smoothstep(0.0, 1.0, a);

  // where this letter ends up
  vec3 to = aTo.xyz;
  vec3 petal = vec3(0.45, 0.01, 0.06);
  vec3 tint = vec3(0.3, 0.72, 0.45) * aMore.x;
  bool flower = aTo.w == 0.0;
  if (flower) {
    float r = aTo.x, t = aTo.y;
    vec3 p = rose(r, t, uBloom);
    vec3 pr = rose(r - 0.03, t, uBloom) - p;
    vec3 pt = rose(r, t + 0.03, uBloom) - p;
    vec3 n = normalize(cross(pr, pt) + 1e-6);
    float sway = 0.02 * sin(uTime * 0.8);
    p *= 1.0 + 0.012 * sin(uTime * 1.1);
    p.xz = turn(uYaw) * p.xz;
    n.xz = turn(uYaw) * n.xz;
    p.yz = turn(uPitch) * p.yz;
    n.yz = turn(uPitch) * n.yz;
    p.xy = turn(-0.1 + sway) * p.xy;
    float lit = abs(dot(n, vec3(-0.35, 0.65, 0.67)));
    float deep = smoothstep(0.1, 0.95, r);
    float inner = (t + 6.28) / 53.41;
    float glow = 0.26 + 1.15 * lit * deep;
    glow *= 1.0 - 0.35 * inner;
    tint = vec3(1.0, 0.08, 0.26) * glow;
    float rim = smoothstep(0.9, 1.0, r);
    tint += vec3(0.4, 0.2, 0.32) * rim * uBloom;
    p.xz += vec2(-0.005, 0.01);
    to = p * 1.34 + vec3(0.0, 1.12, 0.0);
  } else {
    to.xz = turn(uYaw) * to.xz;
  }

  // the stem climbs first, the flower follows
  float climb = (aTo.y + 2.5) / 3.7;
  float queue = flower ? 0.5 : 0.45 * climb;
  queue += 0.2 * hash(seed + 7.0);
  float g = clamp(uGather * 1.7 - queue, 0.0, 1.0);
  g = g * g * (3.0 - 2.0 * g);

  vec3 p = mix(from, ribbon(from, seed), a);
  p = mix(p, to, g);
  float fly = a * (1.0 - g);
  float n = uTime * 0.9 + seed * 40.0;
  p += fly * 0.09 * vec3(sin(n), cos(n * 1.3), sin(n));

  // paper, wax, ink, then rose
  vec3 ink = vec3(1.0, 0.94, 0.81) * aLook.y;
  vec3 base = ink * 0.27;
  float solid = 1.0, alpha = 1.0;
  if (kind == 3.0) {
    base = vec3(0.92, 0.87, 0.77) * aLook.y;
    ink = base * 0.86;
  }
  if (kind == 4.0) {
    float heat = 1.0 + uSplit * 0.7 + uBeat * 0.25;
    ink = vec3(0.95, 0.13, 0.17) * aLook.y * heat;
    base = ink * 0.45;
    alpha = 1.0 - smoothstep(0.6, 1.0, uSplit);
  }
  if (written) {
    ink = mix(vec3(0.16, 0.12, 0.1),
              vec3(0.62, 0.05, 0.13), aLook.y);
    base = ink;
    solid = 0.0;
    alpha = step(aMore.y, uTyped - 0.5);
    if (kind == 6.0) alpha = uCaret.z;
  }
  // one ribbon keeps the paper, two turn rose
  float band = floor(seed * 3.0) / 2.0;
  float dye = clamp(band + 0.5 * hash(seed + 2.0), 0.0, 1.0);
  vec3 warm = mix(vec3(1.0, 0.92, 0.84),
                  vec3(1.0, 0.14, 0.34), dye);
  ink = mix(ink, warm, a);
  ink = mix(ink, tint, g);
  base = mix(base, tint * 0.26, max(a, g));
  solid = a > 0.0 ? smoothstep(0.75, 1.0, g) : solid;
  alpha = mix(alpha, 1.0, smoothstep(0.0, 0.3, a));
  if (written) alpha *= 1.0 - g;

  // letters arrive line by line
  float order = 0.62 * (1.03 - aFrom.y) / 2.06;
  order += 0.3 * hash(seed + 4.0);
  if (!written)
    alpha *= smoothstep(order, order + 0.08, uWeave);

  // the scene, seen from nine steps away
  float near = 9.0 / (9.0 - p.z);
  vec2 px = uView.xy + p.xy * vec2(1, -1) * uScale * near;

  // letters lean away from a fingertip
  vec2 away = px - uTouch.xy;
  float reach = dot(away, away) / (uTouch.z * uTouch.z);
  float push = exp(-reach) * uTouch.w;
  px += away * push * 0.35;
  ink *= 1.0 + push * 0.5;

  float size = aLook.w;
  size = mix(size, 0.056, max(a, g));
  size *= mix(1.0, 0.8, fly) * step(0.02, alpha);
  if (uGlow > 0.5) {
    float hot = max(fly, uSplit * step(3.5, kind)
      * step(kind, 4.5) * (1.0 - a));
    size *= hot * 5.0;
    ink *= hot;
  }
  gl_PointSize = size * uScale * near * uRatio;
  vec2 clip = px / uView.zw - 1.0;
  gl_Position = vec4(clip.x, -clip.y, -p.z * 0.1, 1.0);
  if (size <= 0.0) gl_Position = vec4(2, 2, 2, 1);

  float g0 = aLook.x;
  vCell = vec2(mod(g0, 16.0), floor(g0 / 16.0));
  vInk = ink;
  vBase = base;
  vSolid = solid;
  vAlpha = alpha * uFade;
}`;
