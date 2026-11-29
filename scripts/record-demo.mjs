// Records docs/demo.gif from the /demo console: headless Chrome over CDP, frames encoded with ffmpeg.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const URL = process.env.DEMO_URL ?? "http://localhost:8788/demo";
const OUT = process.argv[2] ?? "docs/demo.gif";
const PORT = 9333;
const dir = mkdtempSync(join(tmpdir(), "demo-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new", "--mute-audio", `--remote-debugging-port=${PORT}`, "--user-data-dir=" + join(dir, "profile"),
  "--blink-settings=preferredColorScheme=0", "--force-dark-mode", "--window-size=1280,800", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(200); }
  }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await send("Page.navigate", { url: URL });
  await sleep(2500);
  const text = async () => (await send("Runtime.evaluate", { expression: "document.body.innerText" })).result.result.value ?? "";
  await send("Runtime.evaluate", { expression: "document.querySelector('input[type=text]')?.focus({preventScroll:true});const l=document.querySelector('[aria-label^=\"Link log\"]');if(l){const f=l.closest('section,div[class*=term]')||l;scrollBy(0,l.getBoundingClientRect().top-120)}" });

  let n = 0, recording = true;
  const t0 = Date.now();
  const grab = (async () => {
    while (recording) {
      const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
      writeFileSync(join(dir, `f${String(n++).padStart(5, "0")}.jpg`), Buffer.from(r.result.data, "base64"));
    }
  })();

  const key = (k, code, text) => send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code, text, windowsVirtualKeyCode: k === "Tab" ? 9 : k === "Enter" ? 13 : undefined })
    .then(() => send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }));
  const type = async (s, ms = 170) => { for (const c of s) { await key(c, "Key" + c.toUpperCase(), c); await sleep(ms); } };
  const enter = () => key("Enter", "Enter", "\r");

  await sleep(1200);
  await type("wx:97035");
  await sleep(700);
  await enter();
  await sleep(4500);              // ERR:CASE ghost reply
  if (!(await text()).includes("ERR:CASE")) throw new Error("retry");
  await key("Tab", "Tab");        // accept the ghost line
  await sleep(1200);
  await enter();
  await sleep(9000);              // forecast crawl
  if (!(await text()).includes("ALERTS")) throw new Error("retry");
  await send("Runtime.evaluate", { expression: "(()=>{const i=document.querySelector('input[type=text]');i.focus({preventScroll:true});i.select()})()" });
  await key("Backspace", "Backspace");
  await sleep(300);
  await type("HELP");
  await sleep(600);
  await enter();
  await sleep(4000);

  recording = false;
  await grab;
  const secs = (Date.now() - t0) / 1000;
  const fps = n / secs;
  console.log(`frames=${n} seconds=${secs.toFixed(1)} capture_fps=${fps.toFixed(1)}`);
  const vf = "scale=960:-1:flags=lanczos";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", fps.toFixed(3), "-i", join(dir, "f%05d.jpg"), "-vf", `fps=12,${vf},palettegen=max_colors=96:stats_mode=diff`, join(dir, "pal.png")]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", fps.toFixed(3), "-i", join(dir, "f%05d.jpg"), "-i", join(dir, "pal.png"), "-lavfi", `fps=12,${vf}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, OUT]);
  if (process.env.KEEP) console.log("frames kept in", dir); else rmSync(dir, { recursive: true, force: true });
} finally {
  chrome.kill();
}
process.exit(0);
