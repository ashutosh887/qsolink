// Browser side of the gateway console: keys a line, crawls the reply at 300 baud, plays opt-in modem tones and shows the ghost's next line.
"use strict";
(() => {
  const EXAMPLES = [
    ["WX:97035", "Forecast and alerts for a ZIP code"],
    ["HFAsk:EVAC ROUTE ZONE 12", "A short answer with its source"],
    ["MSG:W1AW:ALL SAFE", "A message for another station"],
    ["POS:W1AW", "Last known position of a station"],
    ["MSG N4HUR:BRIDGE OUT", "A typo on purpose: a space where a colon belongs"],
  ];
  const HFASK_EXAMPLE = EXAMPLES[1][0];
  const CPS = 30; // 300 baud, 10 bits per character
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // One dry line per failure, keyed by the ERR code at the start of the reply or by link status.
  const QUIPS = {
    "NO TEMPLATE": "No template. The gateway reads five kinds of line, and the weather is the easy one.",
    "UNKNOWN TEMPLATE": "That template does not exist. There are five, and the weather is the easy one.",
    "CASE": "Capitals matter. The gateway is picky.",
    "BAD ZIP": "A ZIP is five digits. Not four, not six.",
    "BAD CALLSIGN": "That callsign would not survive a licence check.",
    "BAD ADDRESS": "That address goes nowhere, even with the internet up.",
    "MISSING FIELD": "Something is missing. The colons are not decoration.",
    "EXTRA WORDS": "Words before the template cost airtime. I trimmed them.",
    "SEPARATOR": "A colon, not a space. Small ghost, firm opinions.",
    "NO SOURCE": "I found nothing to answer with. Try a topic from the list.",
    "PART97:NO BUSINESS TRAFFIC": "Business traffic stays off the air. Part 97 is strict.",
    "PART97:NO CALLSIGN": "The reply forgot to sign, so I held it back.",
  };
  const LINK_QUIPS = {
    "lost-up": "The band ate your line. Again, slower.",
    "cut-up": "A fade cut you off mid-word. Same line, once more.",
    "lost-down": "Your answer faded on the way back. Ask again.",
    "offline": "The gateway did not answer. Same line again.",
    "error": "The gateway would not take that line. Try one from the list below.",
    "limited": "Too many lines this minute. Wait a minute, then key the same line.",
  };
  const GREETING = "The internet is out and the band is open. Start with the weather.";

  const $ = (id) => document.getElementById(id);
  const screen = $("screen"), input = $("line"), form = $("form");
  const bytesEl = $("bytes"), budgetEl = $("budget"), airEl = $("air"), stateEl = $("state"), meterEl = $("meter"), fillEl = $("fill");
  const muteBtn = $("mute");
  const keyBtn = form.querySelector(".key");
  const guide = $("guide"), ghostEl = $("ghost"), quipEl = $("quip"), nextBtn = $("next");
  const announceEl = $("announce");

  let nextLine = null;
  let busy = false;
  let muted = true; // sound is opt-in: nothing plays until the operator turns tones on
  let airMs = 0;
  let ctx = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const utf8 = new TextEncoder();

  // Two-tone FSK, Bell 103 originate pair. Started on the first user gesture.
  function audio() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function tone(ch) {
    const hz = (ch.charCodeAt(0) & 1) ? 1270 : 1070; // mark / space
    const c = audio();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.value = hz;
    g.gain.value = 0.04;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 1 / CPS * 0.9);
  }

  // The gauge under the console: reply bytes against the per-mode budget, amber in the last tenth.
  let cap = Number(budgetEl.textContent) || 256;
  function setBudget(n) {
    cap = n;
    budgetEl.textContent = String(n);
    meterEl.setAttribute("aria-valuemax", String(n));
  }
  function showBytes(n) {
    bytesEl.textContent = String(n);
    fillEl.style.width = Math.min(100, (n / cap) * 100) + "%";
    fillEl.classList.toggle("near", n / cap > 0.9);
  }
  function setBytes(n) {
    showBytes(n);
    meterEl.setAttribute("aria-valuenow", String(n));
  }
  function setAir(ms) { airEl.textContent = (ms / 1000).toFixed(1); }

  function addLine(cls, text) {
    const p = document.createElement("p");
    p.className = "ln " + cls;
    p.textContent = text;
    screen.appendChild(p);
    screen.scrollTop = screen.scrollHeight;
    return p;
  }

  // Types text onto the log at 30 characters a second, keying a tone per character unless the line is never sent.
  async function crawl(el, text, dest, onChar) {
    if (reduced) { el.textContent = text; screen.scrollTop = screen.scrollHeight; return; }
    el.textContent = "";
    let bytes = 0;
    for (const ch of text) {
      el.textContent += ch;
      if (dest !== "quiet") tone(ch);
      if (onChar) onChar(bytes += utf8.encode(ch).length);
      screen.scrollTop = screen.scrollHeight;
      await sleep(1000 / CPS);
    }
  }

  // One readout for the link: what it is doing now, then how the last exchange ended.
  function setState(text, cls = "") {
    stateEl.textContent = text;
    stateEl.parentElement.className = "status " + cls;
  }

  // The ghost sits above the prompt, outside the log, so it never covers a line.
  function showGuide(quip, line, scared) {
    quipEl.textContent = quip;
    ghostEl.classList.remove("scared");
    if (scared) { void ghostEl.getBoundingClientRect(); ghostEl.classList.add("scared"); }
    nextBtn.hidden = !line;
    delete input.dataset.filled;
    nextBtn.textContent = line ? "Use " + line : "";
    nextBtn.title = line ? "Load " + line + " into the line" : "";
    guide.hidden = false;
  }
  function hideGuide() { guide.hidden = true; }

  // why: a log line for failures where no reply arrived to explain itself. Null when the reply is the error.
  function showGhost(why, line, quip) {
    if (why) addLine("why", why);
    nextLine = line || null;
    showGuide(quip, line, true);
    announceEl.textContent = [why, quip, line ? "Next line to key: " + line : ""].filter(Boolean).join(" ");
  }

  function quipFor(reply) {
    const body = reply.replace(/^ERR:/, "");
    const code = Object.keys(QUIPS).find((k) => body.startsWith(k));
    return code ? QUIPS[code] : "That did not work. Try one of the lines below.";
  }

  async function key(line) {
    line = line.trim();
    if (!line || busy) return;
    busy = true; nextLine = null; airMs = 0; setAir(0); setBytes(0);
    input.value = ""; input.disabled = true; keyBtn.disabled = true; keyBtn.classList.remove("ready");
    hideGuide(); announceEl.textContent = "";
    audio();
    setState("Sending", "live");
    const tx = addLine("tx", "");
    let data, fail = "";
    try {
      const res = await fetch("/api/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ line }),
      });
      data = await res.json().catch(() => ({}));
      if (res.status === 429) fail = "limited";
      else if (!res.ok) fail = data.error || "HTTP " + res.status;
      else if (!data.status) fail = "offline";
    } catch {
      fail = "offline";
    }
    if (fail) {
      tx.classList.add("unsent");
      await crawl(tx, line, "quiet");
      if (fail === "limited") {
        setState("Refused", "bad");
        showGhost("Not sent. " + (data.error || "The gateway is taking no more lines this minute."), line, LINK_QUIPS.limited);
      } else if (fail === "offline") {
        setState("Gateway offline", "bad");
        showGhost("Not sent. No connection to the gateway.", line, LINK_QUIPS.offline);
      } else {
        setState("Refused", "bad");
        showGhost("Not sent. The gateway returned an error: " + fail + ".", null, LINK_QUIPS.error);
      }
      return done();
    }

    const sent = data.status === "cut-up" ? line.slice(0, data.up.bytes) : line;
    await crawl(tx, sent);
    airMs = data.up.ms; setAir(airMs);

    if (data.status === "lost-up") {
      setState("Lost going up", "bad");
      showGhost("Your line was lost on the way up. It never reached the gateway.", data.nextLine, LINK_QUIPS["lost-up"]);
      return done();
    }
    if (data.status === "cut-up") {
      setState("Cut by a fade", "warn");
      showGhost("A fade cut your line mid-send. It never reached the gateway.", data.nextLine, LINK_QUIPS["cut-up"]);
      return done();
    }

    setState("Awaiting reply", "live");
    await (reduced ? 0 : sleep(600));
    setState("Receiving", "live");
    if (data.budget) setBudget(data.budget);
    if (data.reply) {
      const rx = addLine(data.ghost ? "rx err" : "rx", "");
      await crawl(rx, data.reply, "", showBytes);
    }
    airMs += data.down.ms; setAir(airMs);
    setBytes(data.down.bytes);

    if (data.status === "lost-down") {
      setState(data.reply ? "Reply faded" : "Reply lost", data.reply ? "warn" : "bad");
      showGhost("The reply faded out on the way down.", data.nextLine, LINK_QUIPS["lost-down"]);
    } else if (data.ghost) {
      setState("Not accepted", "warn");
      const retry = data.nextLine && data.nextLine !== line ? data.nextLine : data.reply.startsWith("ERR:NO SOURCE") && line !== HFASK_EXAMPLE ? HFASK_EXAMPLE : data.nextLine;
      showGhost(null, retry, quipFor(data.reply));
    } else {
      setState("Reply received", "good");
      announceEl.textContent = "Reply: " + data.reply;
    }
    done();
  }

  // On touch screens, focusing would open the keyboard over the reply that just arrived.
  const canHover = matchMedia("(hover: hover)").matches;
  function done() {
    busy = false; input.disabled = false; keyBtn.disabled = false;
    keyBtn.classList.toggle("ready", !!input.value.trim());
    if (canHover) input.focus({ preventScroll: true });
  }

  function fill(text) {
    input.value = text;
    input.focus({ preventScroll: true });
    keyBtn.classList.toggle("ready", !!text.trim());
  }
  nextBtn.addEventListener("click", () => { audio(); if (nextLine) fill(nextLine); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim() && nextLine) return fill(nextLine);
    key(input.value);
  });
  input.addEventListener("input", () => keyBtn.classList.toggle("ready", !!input.value.trim()));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey && nextLine && !input.value && input.dataset.filled !== nextLine) { input.dataset.filled = nextLine; e.preventDefault(); fill(nextLine); }
    if (!input.value && /^[1-5]$/.test(e.key)) { e.preventDefault(); fill(EXAMPLES[Number(e.key) - 1][0]); }
  });
  // The page's "Try it" links scroll to the console by its anchor; this puts the cursor in the field once it is there.
  document.querySelectorAll("[data-key-link]").forEach((a) => a.addEventListener("click", () => {
    if (canHover) setTimeout(() => input.focus({ preventScroll: true }), 400);
  }));

  const list = $("examples");
  EXAMPLES.forEach(([ex, what], i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = ex;
    b.title = what;
    if (i === EXAMPLES.length - 1) b.className = "typo";
    b.addEventListener("click", () => { audio(); fill(ex); });
    li.appendChild(b);
    list.appendChild(li);
  });

  // Sound is opt-in: turning tones on asks first, turning them off does not.
  const consent = $("consent");
  function setTones(on) {
    muted = !on;
    muteBtn.setAttribute("aria-pressed", String(on));
    $("tonestate").textContent = on ? "on" : "off";
    if (on) audio();
  }
  muteBtn.addEventListener("click", () => {
    if (!muted) return setTones(false);
    consent.returnValue = "";
    consent.showModal();
  });
  consent.addEventListener("close", () => {
    if (consent.returnValue === "yes") setTones(true);
    muteBtn.focus();
  });

  addLine("why", "Standing by on 7.070 MHz. Nothing keyed yet.");
  nextLine = EXAMPLES[0][0];
  showGuide(GREETING, nextLine, false);
})();
