// Draws the scene: a glyph atlas, one buffer of letters, one of loose petals.
import { compose, MOTION, CARET } from "./scene.js";

const LETTER_FRAGMENT = `
precision highp float;
uniform sampler2D uAtlas;
uniform float uGlow;
varying vec3 vInk, vBase;
varying vec2 vCell;
varying float vSolid, vAlpha;
void main() {
  vec2 q = gl_PointCoord;
  if (uGlow > 0.5) {
    float d = max(0.0, 1.0 - 2.0 * length(q - 0.5));
    gl_FragColor = vec4(vInk * d * d * 0.085 * vAlpha, 0.0);
    return;
  }
  float ink = texture2D(uAtlas, (vCell + q) / vec2(16.0, 8.0)).a;
  float cell = step(abs(q.x - 0.5), 0.33) * vSolid;
  float a = max(ink, cell) * vAlpha;
  if (a < 0.12) discard;
  gl_FragColor = vec4(mix(vBase, vInk, max(ink, 1.0 - cell)) * a, a);
}`;

const PETAL_VERTEX = `
attribute vec4 aPos;   // x px, y px, size px, blur
attribute vec4 aForm;  // angle, flip, alpha, warmth (dust when negative)
uniform vec4 uView;
uniform float uRatio;
varying vec4 vForm;
varying float vBlur;
void main() {
  vec2 clip = aPos.xy / uView.zw - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = aPos.z * uRatio;
  vForm = aForm;
  vBlur = aPos.w;
}`;

const PETAL_FRAGMENT = `
precision mediump float;
varying vec4 vForm;
varying float vBlur;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  if (vForm.w < 0.0) {
    float d = max(0.0, 1.0 - length(q));
    gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * d * d * vForm.z, 0.0);
    return;
  }
  float c = cos(vForm.x), s = sin(vForm.x);
  q = mat2(c, s, -s, c) * q * 1.35;
  q.x /= max(0.22, abs(vForm.y));
  float wide = 0.62 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (1.0 + 0.45 * q.y);
  float notch = 0.18 * exp(-q.x * q.x * 14.0) * step(0.0, q.y);
  float d = min(wide - abs(q.x), 0.95 - notch - q.y);
  float a = smoothstep(-vBlur * 0.35, vBlur * 0.35 + 0.05, d) * vForm.z;
  float light = 0.42 + 0.4 * (q.y * 0.5 + 0.5) + 0.2 * q.x * vForm.y;
  vec3 col = mix(vec3(0.62, 0.03, 0.12), vec3(0.95, 0.14, 0.3), vForm.w) * light;
  gl_FragColor = vec4(col * a, a);
}`;

const FLOATS = 14;
export const PETAL_FLOATS = 8;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(gl.getProgramInfoLog(p));
  const at = {}, u = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) - 1; i >= 0; i--) {
    const { name } = gl.getActiveAttrib(p, i);
    at[name] = gl.getAttribLocation(p, name);
  }
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(p, i);
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, at, u };
}

// Pack both states of every letter into one interleaved buffer. The shorter
// list repeats: a repeated glyph sits exactly on its twin, so it never shows.
function pack() {
  const { letters, ink, rose } = compose();
  const n = Math.max(letters.length, rose.length);
  const all = [];
  for (let i = 0; i < n; i++) all.push(letters[i % letters.length]);
  const caret = { kind: CARET, x: 0, y: 0, z: 0.012, char: "|", shade: 1, size: 0.17 };
  all.push(...ink, caret);

  // Woven letters are drawn slightly bolder than the ones she reads.
  const key = (l) => (l.kind < 5 ? "b" : "r") + l.char;
  const chars = [...new Set(all.map(key))].slice(0, 128);
  const index = new Map(chars.map((c, i) => [c, i]));
  const data = new Float32Array(all.length * FLOATS);
  all.forEach((l, i) => {
    const to = rose[i % rose.length];
    const size = l.size || (l.kind === 4 ? 0.034 : 0.052);
    data.set([
      l.x, l.y, l.z, l.kind,
      index.get(key(l)) || 0, l.shade, Math.random(), size,
      to[0], to[1], to[2], to[3],
      to[4], l.order || 0,
    ], i * FLOATS);
  });
  return { data, chars, count: all.length, glow: Math.floor(n / 3) };
}

function atlas(gl, chars, font) {
  const c = document.createElement("canvas");
  const size = 128;
  c.width = size * 16;
  c.height = size * 8;
  const g = c.getContext("2d");
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.lineJoin = "round";
  chars.forEach((entry, i) => {
    const at = [[...entry].slice(1).join(""), (i % 16 + 0.5) * size, (Math.floor(i / 16) + 0.7) * size];
    // Emoji and other wide marks are scaled to sit in the line.
    g.font = `${size * 0.8}px ${font}`;
    const wide = g.measureText(at[0]).width;
    if (wide > size * 0.62) g.font = `${(size * 0.8 * size * 0.62) / wide}px ${font}`;
    g.fillText(...at);
    if (entry[0] === "b") g.strokeText(...at);
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

export function createRenderer(canvas, font) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL is not available");
  const packed = pack();
  let letters, petals, letterBuffer, petalBuffer;

  function setup() {
    letters = program(gl, MOTION, LETTER_FRAGMENT);
    petals = program(gl, PETAL_VERTEX, PETAL_FRAGMENT);
    letterBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, letterBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);
    petalBuffer = gl.createBuffer();
    atlas(gl, packed.chars, font);
    gl.enable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 1);
  }
  setup();

  function bind(prog, buffer, layout, floats) {
    gl.useProgram(prog.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    let offset = 0;
    for (const [name, size] of layout) {
      const loc = prog.at[name];
      if (loc !== undefined) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, floats * 4, offset * 4);
      }
      offset += size;
    }
  }

  return {
    setup,
    // Petals from `front` onwards fall in front of the scene, the rest behind it.
    draw(state, view, petalData, petalCount, front) {
      if (gl.isContextLost()) return;
      const { width, height, ratio } = view;
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const drawPetals = (from, to) => {
        gl.disable(gl.DEPTH_TEST);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        bind(petals, petalBuffer, [["aPos", 4], ["aForm", 4]], PETAL_FLOATS);
        if (from === 0) gl.bufferData(gl.ARRAY_BUFFER, petalData, gl.DYNAMIC_DRAW);
        gl.uniform4f(petals.u.uView, view.x, view.y, width / 2, height / 2);
        gl.uniform1f(petals.u.uRatio, ratio);
        gl.drawArrays(gl.POINTS, from, to - from);
      };
      drawPetals(0, front);

      bind(letters, letterBuffer, [["aFrom", 4], ["aLook", 4], ["aTo", 4], ["aMore", 2]], FLOATS);
      const { u } = letters;
      gl.uniform4f(u.uView, view.x, view.y, width / 2, height / 2);
      gl.uniform1f(u.uRatio, ratio);
      gl.uniform1f(u.uScale, view.scale);
      gl.uniform4fv(u.uTouch, view.touch);
      gl.uniform3fv(u.uCaret, view.caret);
      for (const key in state) if (u[key]) gl.uniform1f(u[key], state[key]);

      gl.enable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(u.uGlow, 0);
      gl.drawArrays(gl.POINTS, 0, packed.count);

      const hot = (state.uUndo > 0 && state.uGather < 1) || (state.uSplit > 0 && state.uSplit < 1);
      if (hot) {
        gl.depthMask(false);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.uniform1f(u.uGlow, 1);
        gl.drawArrays(gl.POINTS, 0, packed.glow);
      }

      drawPetals(front, petalCount);
    },
  };
}
