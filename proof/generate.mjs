// Deterministic generator for proof/messages.jsonl: 200 lines, 40 per template, 6 malformed per template.
import { writeFileSync } from "node:fs";
import { rng } from "../src/transport.ts";
import { parse } from "../src/templates.ts";

const rand = rng(20261204);
const pick = (a) => a[Math.floor(rand() * a.length)];
function shuffle(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// 40 distinct real US ZIP codes (cities across the country, hurricane/quake/fire/flood regions).
const ZIPS = [
  "10001", "11201", "02108", "19103", "20001", "21201", "23510", "27601", "28202", "29401",
  "30303", "32202", "33101", "33602", "35203", "36602", "37203", "38103", "39201", "70112",
  "77002", "78701", "73102", "63101", "55401", "60601", "48201", "44113", "80202", "84101",
  "85004", "87101", "89101", "90012", "92101", "94102", "97035", "98101", "99501", "96813",
];
const CALLS = [
  "W1AW", "K7ABC", "N5XYZ", "KD9QRS", "W6RHK", "AA4DD", "K0JLM", "N2MWB", "WB8CPT", "KF5TEV",
  "W3XYZ", "K4RHT", "N7QPL", "KC1ABC", "W9ZZZ", "AB2CD", "K8LMN", "WA6SGT", "N1TGV", "KE7JJR",
  "W0RPL", "K5EMG", "N4HUR", "KB3FLD", "W7WND", "AG6RSC", "K2QUK", "N9SHL", "WD5TOR", "KI4MED",
  "W2EVC", "K6FIR", "N3BRG", "KA9CRW", "WN4STM", "K1ICE", "N8PWR", "KJ6GEN", "W5LEV", "AC0RLF",
];
const EMAILS = [
  "mom@example.org", "dad@example.net", "sis@example.com", "bro@example.org", "aunt.lee@example.com", "gran@example.net",
  "uncle.tom@example.org", "cousin.jo@example.com", "family@example.org", "neighbor@example.net",
];
const EMAIL_CONTENT = [
  ["SAFE", "WE ARE SAFE AT THE SHELTER. POWER OUT. WILL CALL WHEN PHONES WORK"],
  ["OK", "ALL OK HERE. HOUSE DRY. NO INJURIES. CHECKING ON NEIGHBORS"],
  ["EVACUATED", "LEFT HOME THIS MORNING. AT REDCROSS SHELTER AT HIGH SCHOOL"],
  ["NEED MEDS", "DAD NEEDS INSULIN. PLEASE CALL COUNTY HEALTH AND TELL THEM"],
  ["ROAD CLOSED", "HIGHWAY FLOODED. WE ARE STAYING PUT. FOOD AND WATER FINE"],
  ["WHERE ARE YOU", "NO WORD FROM YOU SINCE THE STORM. PLEASE REPLY WHEN YOU CAN"],
  ["PICK UP", "CAN YOU PICK UP GRANDMA AT THE CHURCH SHELTER TOMORROW"],
  ["GENERATOR", "GENERATOR IS RUNNING. HAVE FUEL FOR TWO DAYS. ALL WELL"],
  ["FOUND KIDS", "KIDS ARE WITH US AND SAFE. SCHOOL BUS REACHED THE SHELTER"],
  ["TREE DOWN", "TREE HIT THE ROOF BUT NOBODY HURT. STAYING AT NEIGHBORS"],
];
const MSG_TEXT = [
  "WE ARE SAFE AT SHELTER", "ALL FAMILY ACCOUNTED FOR", "NEED WATER AT 5TH AND MAIN", "POWER OUT SINCE 0300 LOCAL",
  "TELL MOM I AM OK", "ROAD TO COUNTY HOSPITAL OPEN", "REPEATER DOWN USE SIMPLEX 146.52", "SHELTER FULL TRY HIGH SCHOOL",
  "CHECKING IN FROM FLOODED AREA", "NEED INSULIN AT COMMUNITY CENTER", "BRIDGE ON ROUTE 9 OUT", "EVACUATING NORTH AT DAWN",
  "GENERATOR FUEL LOW", "HAVE ROOM FOR TWO AT MY HOUSE", "LOST CONTACT WITH BASE CAMP", "RELAY TO RED CROSS PLEASE",
  "HOUSE DAMAGED BUT SAFE", "CELL TOWERS ARE DOWN", "WILL MONITOR 7.185 AT NOON", "SEND MEDICAL TEAM TO GYM",
];
const QUESTIONS = [
  "NEAREST OPEN SHELTER TO 97035", "EVACUATION ROUTE FOR ZONE 12", "HOW TO PURIFY FLOOD WATER", "SIGNS OF HYPOTHERMIA AND FIRST STEPS",
  "SAFE GENERATOR PLACEMENT CO RISK", "HOW LONG IS REFRIGERATED FOOD SAFE WITHOUT POWER", "CPR STEPS FOR ADULT", "HOW TO STOP SEVERE BLEEDING",
  "WHERE TO FIND RED CROSS SHELTER IN HOUSTON", "TORNADO SAFE ROOM IN MOBILE HOME", "HOW TO SHUT OFF NATURAL GAS", "WILDFIRE EVACUATION GO BAG LIST",
  "TSUNAMI WARNING WHAT TO DO ON FOOT", "HOW TO TREAT HEAT STROKE", "WHAT TO DO IF TRAPPED IN CAR IN FLOOD", "HOW TO SIGNAL RESCUE HELICOPTER",
  "SAFE DRINKING WATER AFTER HURRICANE", "INSULIN STORAGE WITHOUT REFRIGERATION", "HOW TO FIND MISSING FAMILY AFTER DISASTER", "FEMA DISASTER ASSISTANCE PHONE NUMBER",
  "WHAT TO DO DURING EARTHQUAKE AFTERSHOCK", "HOW TO MAKE SHELTER IN WINTER STORM", "FIRST AID FOR BURNS", "SANDBAG PLACEMENT FOR FLOOD",
  "DOGS AND PETS IN EVACUATION SHELTERS", "CARBON MONOXIDE SYMPTOMS", "HOW TO CHECK HOUSE FOR GAS LEAK", "WHAT FREQUENCIES FOR ARES NET",
  "HOW TO TURN OFF ELECTRICITY AT PANEL", "BOIL WATER ADVISORY HOW LONG TO BOIL", "SPLINT A BROKEN ARM", "HOW TO RATION FOOD FOR THREE DAYS",
  "WHAT IS A STORM SURGE EVACUATION LEVEL", "SIGNS OF DEHYDRATION IN CHILDREN", "RIVER CREST FORECAST FOR SPRINGFIELD", "SAFE TO DRIVE ON ICE ROADS",
  "HOW TO RESTART GENERATOR AFTER FLOOD", "HOW TO CALL 911 WITHOUT CELL SERVICE", "SHELTER IN PLACE VS EVACUATE CHEMICAL SPILL", "WHAT TO PACK FOR 72 HOUR KIT",
  "HOW TO MARK HOUSE SEARCHED AFTER DISASTER", "WHERE TO GET POTABLE WATER IN NEW ORLEANS",
];

const zips = shuffle(ZIPS);
const calls = shuffle(CALLS);
const questions = shuffle(QUESTIONS);
const msgs = shuffle(MSG_TEXT);

function validLine(t, i) {
  switch (t) {
    case "WX": return `WX:${zips[i]}`;
    case "POS": return `POS:${calls[i]}`;
    case "EMAIL": {
      const [s, b] = EMAIL_CONTENT[i % EMAIL_CONTENT.length];
      return `EMAIL:${EMAILS[(i + Math.floor(i / 10)) % EMAILS.length]}:${s}:${b}`;
    }
    case "MSG": return `MSG:${calls[(i + 7) % 40]}:${msgs[i % msgs.length]}`;
    case "HFAsk": return `HFAsk:${questions[i]}`;
  }
}

// Six varied corruptions per template, applied to a valid line.
const CORRUPT = {
  WX: [
    (l) => l.replace(":", " "), // wrong separator
    () => "WX:", // missing field
    (l) => l.toLowerCase(), // lowercase template
    (l) => `PLEASE SEND ${l}`, // extra words
    (l) => l.slice(0, -1), // bad ZIP, 4 digits
    (l) => l.replace(/\d{2}$/, "AB"), // bad ZIP, letters
  ],
  POS: [
    (l) => l.replace(":", ";"),
    () => "POS:",
    (l) => l.toLowerCase(),
    (l) => `WHERE IS ${l}`,
    () => "POS:12345", // bad callsign
    (l) => l.replace(/[A-Z]+$/, "") + "!!", // bad callsign
  ],
  EMAIL: [
    (l) => l.replace(/:/g, ";"),
    (l) => l.split(":").slice(0, 2).join(":"), // missing subject and body
    (l) => l.toLowerCase(),
    (l) => `PLEASE ${l}`,
    (l) => l.replace("@", "AT"), // bad address
    (l) => l.replace(/^EMAIL:[^:]*/, "EMAIL:nobody@nowhere"), // address without a dot
  ],
  MSG: [
    (l) => l.replace(/^MSG:/, "MSG "),
    (l) => l.split(":").slice(0, 2).join(":"), // missing text
    (l) => l.toLowerCase(),
    (l) => `TELL THEM ${l}`,
    (l) => l.replace(/^MSG:[^:]*/, "MSG:HELLO"), // bad callsign
    (l) => l.replace(/^MSG:[^:]*/, "MSG:99999"), // bad callsign
  ],
  HFAsk: [
    (l) => l.replace(":", ";"),
    () => "HFAsk:",
    (l) => l.toLowerCase(),
    (l) => `PLEASE HELP ${l}`,
    (l) => l.replace(":", " "),
    (l) => "Hfask" + l.slice(5),
  ],
};

const TEMPLATES = ["WX", "POS", "EMAIL", "MSG", "HFAsk"];
const rows = [];
for (const t of TEMPLATES) {
  const bad = new Set([0, 1, 2, 3, 4, 5].map((k) => k * 6 + Math.floor(rand() * 6))); // spread across 40 slots
  let k = 0;
  for (let i = 0; i < 40; i++) {
    const intended = validLine(t, i);
    const malformed = bad.has(i);
    const line = malformed ? CORRUPT[t][k++](intended) : intended;
    const ok = parse(line).ok;
    if (ok === malformed) throw new Error(`generator bug: ${JSON.stringify(line)} malformed=${malformed}`);
    rows.push({ template: t, line, intended, malformed, expect: malformed ? "ghost" : "ok" });
  }
}
const out = shuffle(rows).map((r, n) => ({ id: `P${String(n + 1).padStart(3, "0")}`, ...r }));
{
  const seen = new Set();
  for (const r of out) {
    if (seen.has(r.line)) throw new Error("duplicate line " + r.line);
    seen.add(r.line);
  }
}
writeFileSync(new URL("./messages.jsonl", import.meta.url), out.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log(`wrote ${out.length} lines, ${out.filter((r) => r.malformed).length} malformed`);
