// Plays the whole story in real Chrome. Usage: npm test
// Options: a live URL to test, and --only=text to run matching scenarios.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "./serve.mjs";
import { LETTER } from "../js/letter.js";
import { layout } from "../js/scene.js";

const live = process.argv.find((a) => a.startsWith("http"));
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";
const server = live ? { url: live, close() {} } : await serve();
const url = server.url + "?debug";
const out = fileURLToPath(new URL("./output/", import.meta.url));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--autoplay-policy=user-gesture-required"] });
const results = [];
const desktop = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

async function scenario(name, options, body, before) {
  if (!name.includes(only)) return;
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const check = (label, ok, detail = "") => {
    results.push(Boolean(ok));
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${label}${ok || detail === "" ? "" : "  -> " + JSON.stringify(detail)}`);
  };
  const t = {
    page, check, errors,
    phase: (p, timeout = 30000) => page.waitForFunction((p) => document.documentElement.dataset.phase === p, p, { timeout }),
    now: () => page.evaluate(() => document.documentElement.dataset.phase),
    get: (key) => page.evaluate((k) => window.scene.state[k], key),
    sound: () => page.evaluate(() => window.scene.sound.state),
    shed: () => page.evaluate(() => {
      const d = window.scene.petals.data;
      let n = 0;
      for (let i = window.scene.petals.front; i < window.scene.petals.count; i++) if (d[i * 8 + 6] > 0) n++;
      return n;
    }),
    shot: (n) => page.screenshot({ path: `${out}${name.replace(/\W+/g, "-")}-${n}.png` }),
    fits: () => page.evaluate(() => {
      const bad = [], seen = [];
      for (const id of ["caption", "hint", "again", "sound", "touch"]) {
        const el = document.getElementById(id), r = el.getBoundingClientRect();
        if (el.hidden || !r.width || (["caption", "hint"].includes(id) && !el.classList.contains("on"))) continue;
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(id + " off screen");
        for (const [other, q] of seen)
          if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) bad.push(id + " over " + other);
        seen.push([id, r]);
      }
      if (document.documentElement.scrollWidth > innerWidth) bad.push("page scrolls sideways");
      return bad;
    }),
    // Height of one typed letter and position of the page, in CSS pixels.
    readable: () => page.evaluate((step) => {
      const { view, canvas } = window.scene, r = document.getElementById("touch").getBoundingClientRect();
      return { advance: +(step * view.scale).toFixed(1), top: Math.round(r.top), inside: r.top >= 0 && r.left >= 0 && r.right <= canvas.clientWidth };
    }, layout()[0].step),
    async settled(ms = 900) { await page.waitForTimeout(ms); },
  };
  try {
    await before?.(page, context);
    await page.goto(url);
    await body(t);
    check("no page errors", errors.length === 0, errors);
  } catch (e) {
    check("completed", false, e.message.split("\n")[0]);
  }
  await context.close();
}

const toRose = async (t, act) => {
  await t.phase("sealed"); await act();
  await t.phase("written"); await t.page.waitForSelector("#touch:not([hidden])"); await act();
  await t.phase("rose", 40000); await t.page.waitForSelector("#again:not([hidden])");
};

const scenarios = [
  () => scenario("desktop", desktop, async (t) => {
    const { page, check } = t;
    await t.phase("sealed");
    check("caption greets", (await page.textContent("#caption")) === LETTER.greeting);
    check("silent before the first click", (await t.sound()).context === undefined);
    await t.settled(1500);
    check("layout while sealed", !(await t.fits()).length, await t.fits());
    await page.mouse.click(1200, 60);
    check("clicking elsewhere does nothing", (await t.now()) === "sealed");
    await page.dblclick("#touch");
    await t.phase("opening");
    await t.settled(1200);
    const s = await t.sound();
    check("music starts on open", s.context === "running" && s.gain > 0.3, s);
    await page.click("#sound"); await t.settled(1800);
    check("sound button mutes", (await t.sound()).gain < 0.02 && (await page.textContent("#sound")) === "sound off", await t.sound());
    await page.click("#sound"); await t.settled(1800);
    check("sound button unmutes", (await t.sound()).gain > 0.7, await t.sound());
    await t.phase("written");
    check("whole letter typed", (await t.get("uTyped")) === layout().length, await t.get("uTyped"));
    check("letter given to screen readers", (await page.textContent("#voice")) === LETTER.lines.join(" "));
    await page.waitForSelector("#touch:not([hidden])"); await t.settled();
    check("layout with letter", !(await t.fits()).length, await t.fits());
    await page.click("#touch");
    await t.phase("bud"); await t.phase("blooming"); await t.phase("rose");
    check("fully bloomed", (await t.get("uBloom")) === 1 && (await t.get("uGather")) === 1);
    await page.waitForSelector("#again:not([hidden])"); await t.settled(1800);
    check("layout with rose", !(await t.fits()).length, await t.fits());
    check("closing words", (await page.textContent("#caption")) === LETTER.ending);
    check("no code on screen", (await page.locator("#code, pre").count()) === 0);
    await t.shot("rose");
    const yaw = await t.get("uYaw");
    await page.mouse.move(900, 400); await page.mouse.down(); await page.mouse.move(1200, 420, { steps: 12 }); await page.mouse.up();
    check("dragging turns the rose", (await t.get("uYaw")) - yaw > 1.5);
    check("hint leaves after dragging", !(await page.evaluate(() => document.getElementById("hint").classList.contains("on"))));
    const before = await t.shed();
    await page.mouse.click(720, 280); await t.settled(150);
    check("clicking the rose sheds petals", (await t.shed()) >= before + 3, [before, await t.shed()]);
    const y2 = await t.get("uYaw"); await page.keyboard.press("ArrowLeft"); await t.settled(400);
    check("arrow keys turn it", (await t.get("uYaw")) < y2);
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 > 1500 ? r(n / 1.5) : requestAnimationFrame(f); }; f(); }));
    check(`frame rate (${Math.round(fps)} fps)`, fps > 30);
    await page.click("#again"); await t.phase("sealed");
    check("replay starts over", (await t.get("uBloom")) === 0 && (await t.get("uTyped")) === 0 && (await page.isHidden("#again")));
    await page.click("#touch"); await t.phase("writing");
    check("replay opens again", true);
  }),

  () => scenario("phone", phone, async (t) => {
    const { page, check } = t;
    await t.phase("sealed"); await t.settled(1500);
    check("touch wording", (await page.textContent("#hint")) === "touch the heart to open it");
    check("layout while sealed", !(await t.fits()).length, await t.fits());
    await t.shot("sealed");
    await page.tap("#touch"); await t.phase("written"); await page.waitForSelector("#touch:not([hidden])"); await t.settled();
    check("music plays after a tap", (await t.sound()).context === "running");
    check("layout with letter", !(await t.fits()).length, await t.fits());
    check("letter is readable", (await t.readable()).inside && (await t.readable()).advance >= 7, await t.readable());
    await t.shot("letter");
    await page.tap("#touch"); await t.phase("rose"); await page.waitForSelector("#again:not([hidden])"); await t.settled(1500);
    check("layout with rose", !(await t.fits()).length, await t.fits());
    await t.shot("rose");
    const before = await t.shed(); await page.touchscreen.tap(195, 260); await t.settled(150);
    check("tapping the rose sheds petals", (await t.shed()) >= before + 3);
    const yaw = await t.get("uYaw");
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 230 }] });
    await touch("touchStart", 100); for (let x = 110; x <= 300; x += 10) { await touch("touchMove", x); await page.waitForTimeout(16); }
    await page.waitForTimeout(80); await touch("touchEnd"); // Chrome swallows a tap right after a synthetic fling
    check("swiping turns the rose", (await t.get("uYaw")) - yaw > 1); await t.settled(600);
    await page.tap("#sound"); check("sound toggles by tap", (await t.sound()).muted);
    await page.tap("#again"); await t.phase("sealed"); check("replay by tap", true);
  }),

  () => scenario("refresh, resize, idle", desktop, async (t) => {
    const { page, check } = t;
    await t.phase("sealed"); await page.click("#touch"); await t.phase("writing");
    await page.reload(); await t.phase("sealed");
    check("refresh mid-letter starts cleanly", (await t.get("uRise")) === 0);
    await page.click("#touch"); await t.phase("written");
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForSelector("#touch:not([hidden])"); await t.settled();
    check("resizing keeps the layout", !(await t.fits()).length, await t.fits());
    await t.shot("resized");
    await t.phase("becoming", 60000);
    check("letter moves on by itself if untouched", true);
    await page.evaluate(() => { const g = window.scene.canvas.getContext("webgl").getExtension("WEBGL_lose_context"); g.loseContext(); setTimeout(() => g.restoreContext(), 400); });
    await t.phase("rose"); await t.settled(500);
    const lit = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => {
      const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
      g.drawImage(window.scene.canvas, 0, 0, 64, 64); r(g.getImageData(0, 0, 64, 64).data.filter((v, i) => i % 4 === 0 && v > 60).length); })));
    check("recovers from a lost graphics context", lit > 20, lit);
    await t.shot("recovered");
  }),

  () => scenario("keyboard", desktop, async (t) => {
    await toRose(t, async () => { await t.page.focus("#touch"); await t.page.keyboard.press("Enter"); });
    t.check("whole story by keyboard", true);
    await t.page.focus("#again"); await t.page.keyboard.press("Space"); await t.phase("sealed");
    t.check("replay by keyboard", true);
  }),

  () => scenario("reduced motion", { ...phone, reducedMotion: "reduce" }, async (t) => {
    await toRose(t, () => t.page.tap("#touch"));
    t.check("reaches the rose", (await t.get("uBloom")) === 1);
    await t.settled(300);
    const a = await t.get("uYaw"); await t.settled(600);
    t.check("nothing spins by itself", Math.abs((await t.get("uYaw")) - a) < 0.001);
    await t.shot("rose");
  }),

  () => scenario("no WebGL", phone, async (t) => {
    await t.phase("plain");
    t.check("shows the letter as text", (await t.page.innerText("#plain-text")).includes(LETTER.lines.at(-1)));
    await t.shot("plain");
  }, (page) => page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === "webgl" ? null : get.call(this, k, ...a); };
  })),

  () => scenario("missing font", desktop, async (t) => {
    await t.phase("sealed"); await t.settled();
    t.check("still opens", !(await t.fits()).length, await t.fits());
    t.errors.length = 0; // the blocked request itself is logged
  }, (page) => page.route("**/*.woff2", (r) => r.abort())),

  () => scenario("no JavaScript", { ...phone, javaScriptEnabled: false }, async (t) => {
    t.check("explains itself", (await t.page.innerText("body")).includes("needs JavaScript"));
  }),

  ...[["small phone", 320, 568], ["phone sideways", 844, 390], ["tablet", 820, 1180], ["tablet sideways", 1180, 820], ["laptop", 1280, 640], ["wide", 2560, 1080]]
    .map(([name, width, height]) => () => scenario(name, { viewport: { width, height } }, async (t) => {
      await t.phase("sealed"); await t.settled(1500);
      t.check(`${width}x${height} sealed`, !(await t.fits()).length, await t.fits());
      await t.page.click("#touch"); await t.phase("written"); await t.page.waitForSelector("#touch:not([hidden])"); await t.settled();
      t.check(`${width}x${height} letter`, !(await t.fits()).length, await t.fits());
      const r = await t.readable();
      t.check(`${width}x${height} letter is readable (${r.advance}px per character)`, r.inside && r.advance >= (height < 480 ? 4.5 : 6), r);
      await t.shot("letter");
      await t.page.click("#touch"); await t.phase("rose"); await t.page.waitForSelector("#again:not([hidden])"); await t.settled(1500);
      t.check(`${width}x${height} rose`, !(await t.fits()).length, await t.fits());
      await t.shot("rose");
    })),
];

// Seven at a time keeps the whole run near a minute without starving the GPU.
const queue = [...scenarios];
await Promise.all(Array.from({ length: 7 }, async () => { while (queue.length) await queue.shift()(); }));
await browser.close();
server.close();
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
