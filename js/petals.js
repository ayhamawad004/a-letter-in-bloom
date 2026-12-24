// Loose petals and dust, drifting through the dark. Positions are in pixels.
import { PETAL_FLOATS } from "./gl.js";

const DRIFTING = 26, SHED = 34, DUST = 44;
const TOTAL = DRIFTING + SHED + DUST;
const rand = (a, b) => a + Math.random() * (b - a);

export function createPetals(calm) {
  const data = new Float32Array(TOTAL * PETAL_FLOATS);
  const all = Array.from({ length: TOTAL }, (_, i) => ({
    kind: i < DRIFTING ? "drift" : i < DRIFTING + DUST ? "dust" : "shed",
    x: Math.random(), y: Math.random(), depth: Math.random(),
    angle: rand(0, 6.28), spin: rand(-0.7, 0.7), phase: rand(0, 6.28),
    hue: Math.random(), life: 0, vx: 0, vy: 0, size: 0,
  }));

  return {
    data,
    count: TOTAL,
    front: DRIFTING + DUST, // shed petals fall in front of everything
    // Let one petal go from a point on the rose.
    shed(x, y, unit) {
      const p = all.find((q) => q.kind === "shed" && q.life <= 0);
      if (!p) return false;
      Object.assign(p, {
        x, y, life: 1, age: 0, size: unit * rand(0.24, 0.36),
        vx: rand(-0.35, 0.35) * unit, vy: rand(-0.25, 0.05) * unit,
        spin: rand(-1.4, 1.4),
      });
      return true;
    },
    clear() {
      for (const p of all) p.life = 0;
    },
    step(dt, time, amount, view) {
      const { width, height, unit } = view;
      const speed = calm ? 0 : 1;
      all.forEach((p, i) => {
        let x, y, size, blur = 0.15, alpha, warmth = p.hue;
        p.angle += p.spin * dt * speed;
        const flip = Math.cos(time * 0.9 * speed + p.phase);
        if (p.kind === "shed") {
          if (p.life > 0) {
            p.age += dt;
            p.vy += (unit * 0.62 - p.vy) * dt * 0.7;
            p.vx += Math.cos(p.age * 2.1 + p.phase) * unit * 0.75 * dt;
            p.vx *= 1 - 0.5 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.y > height + 30 || p.age > 9) p.life = 0;
          }
          ({ x, y, size } = p);
          alpha = p.life > 0 ? Math.min(1, p.age * 4) * Math.min(1, (9 - p.age) / 1.5) : 0;
        } else if (p.kind === "drift") {
          p.y += dt * speed * (0.018 + 0.03 * p.depth);
          if (p.y > 1.05) Object.assign(p, { y: -0.05, x: Math.random() });
          x = (p.x + 0.025 * Math.sin(time * 0.4 * speed + p.phase)) * width;
          y = p.y * height;
          size = unit * (0.1 + 0.15 * p.depth);
          blur = 0.35 + 0.9 * Math.abs(p.depth - 0.6);
          alpha = amount * (0.25 + 0.5 * p.depth);
        } else {
          p.y -= dt * speed * 0.008 * (0.4 + p.depth);
          if (p.y < -0.02) p.y = 1.02;
          x = p.x * width;
          y = p.y * height;
          size = 2.5 + 3.5 * p.depth;
          alpha = amount * (0.35 + 0.3 * Math.sin(time * 1.3 * speed + p.phase));
          warmth = -1;
        }
        // Behind the code, petals dim so the text stays legible.
        if (view.inPanel(x, y)) alpha *= 0.35;
        data.set([x, y, size, blur, p.angle, flip, Math.max(0, alpha), warmth], i * PETAL_FLOATS);
      });
    },
  };
}
