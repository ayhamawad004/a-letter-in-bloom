// The panel that shows scene.js, scrolled to whichever part is running.
const TOKENS = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(const|let|for|if|else|return|function|import|export|from|attribute|uniform|varying|bool|float|vec2|vec3|vec4|mat2|void)\b|\b(\d+(?:\.\d+)?(?:e-?\d+)?)\b/g;
const CLASS = ["c", "s", "k", "n"];

function paint(line) {
  const row = document.createElement("div");
  let last = 0;
  for (const m of line.matchAll(TOKENS)) {
    row.append(line.slice(last, m.index));
    const span = document.createElement("span");
    span.className = CLASS[m.slice(1).findIndex(Boolean)];
    span.textContent = m[0];
    row.append(span);
    last = m.index + m[0].length;
  }
  row.append(line.slice(last));
  return row;
}

export async function createCode(panel, sheet) {
  const res = await fetch(new URL("./scene.js", import.meta.url));
  if (!res.ok) throw new Error(`scene.js: ${res.status}`);
  const lines = (await res.text()).trimEnd().split("\n").map((l) => l.trimEnd());
  sheet.replaceChildren(...lines.map(paint));
  const last = sheet.appendChild(document.createElement("div"));
  last.className = "last";

  let y = 0, target = 0, limit = 0;
  const measure = () => {
    limit = Math.max(0, sheet.scrollHeight - panel.clientHeight * 0.72);
  };
  const aim = (row, lead = 0.2) => {
    target = Math.max(0, Math.min(limit, row.offsetTop - panel.clientHeight * lead));
  };
  let current = sheet.firstChild;
  measure();

  return {
    // Head for a "// ---- section" heading, or the end of the file.
    goTo(name) {
      const i = lines.findIndex((l) => l.startsWith("// ---- " + name));
      current = name === "end" ? last : sheet.children[Math.max(0, i)];
      aim(current);
    },
    type(text) {
      last.textContent = text;
    },
    resize() {
      measure();
      aim(current);
    },
    reset() {
      last.textContent = "";
      current = sheet.firstChild;
      target = 0;
    },
    step(dt, calm) {
      // Reads downwards slowly while a scene plays, and eases to the next one.
      if (current !== last && !calm) target = Math.min(limit, target + dt * 5);
      y = calm ? target : y + (target - y) * (1 - Math.exp(-dt * 1.5));
      sheet.style.transform = `translate3d(0,${(-y).toFixed(2)}px,0)`;
    },
  };
}
