// Drill mode for emergency exercises: marks every reply and every stored message as an exercise.
import { byteLength, budgetFor, fitToBudget, clipBytes, CUT_MARK, DEFAULT_MODE, type Mode } from "./budget.ts";
import { budgetDecision, finalize, part97Decision, type Agent, type Decision, type Handled } from "./gateway.ts";
import type { Parsed } from "./templates.ts";

export const EXERCISE = "EXERCISE";
export const MESSAGE_MARK = `${EXERCISE} ${EXERCISE} ${EXERCISE}`; // the usual ARES/RACES wording, put in front of stored text
const MARK = ` ${EXERCISE}`;

// Drill is a station setting chosen by whoever runs the exercise, never a flag an operator keys on air.
export function drillFromEnv(env: Record<string, string | undefined> = process.env): boolean {
  const v = env.QSOLINK_DRILL?.trim().toLowerCase();
  return v === "1" || v === "true";
}

export const isExerciseText = (text: string): boolean => text.includes(MESSAGE_MARK);

// The reply with EXERCISE added, signed once and within the mode's budget. Never throws.
// The word goes in front of " KEY:" on a ghost line and in front of the callsign otherwise, so a reply still starts
// with ERR: when it is a ghost line, and the line after KEY: is still the exact line to key.
export function markReply(reply: string, callsign: string, mode: Mode = DEFAULT_MODE): string {
  const tail = ` ${callsign}`;
  const budget = budgetFor(mode);
  const signed = finalize(String(reply ?? ""), callsign, mode);
  const body = signed.slice(0, -tail.length);
  const key = body.indexOf(" KEY:");
  if (key >= 0) {
    if (body.slice(0, key).endsWith(MARK)) return signed;
    const head = body.slice(0, key);
    const rest = body.slice(key);
    const room = budget - byteLength(rest + tail + MARK);
    // Cut the reason, never the line to key. With no room for the cut mark the reason is clipped to its first bytes, so the
    // reply still starts with ERR:. A key line too long for even that falls through to the plain cut below.
    if (room >= byteLength("ERR:")) {
      const reason = room >= byteLength("ERR:") + byteLength(CUT_MARK) ? fitToBudget(head, mode, room) : clipBytes(head, room);
      return reason + MARK + rest + tail;
    }
  } else if (body.endsWith(MARK) || body === EXERCISE) {
    return signed;
  }
  if (!body) return EXERCISE + tail;
  return fitToBudget(body, mode, budget - byteLength(MARK + tail)) + MARK + tail;
}

// A handled reply marked for drill, with the budget and Part 97 decisions run again on the text that goes on air.
export function markHandled(handled: Handled, callsign: string, mode: Mode = DEFAULT_MODE): Handled {
  const reply = markReply(handled.reply, callsign, mode);
  const decisions: Decision[] = handled.decisions.map((d) =>
    d.check === "budget" ? budgetDecision(reply, mode)
      : d.check === "part97" && d.decision === "allow" ? part97Decision(reply, callsign)
      : d);
  return { ...handled, reply, decisions };
}

const modifiers = (r: { precedence?: string; format?: string }) =>
  `${r.precedence ? ` PRI:${r.precedence}` : ""}${r.format ? ` FMT:${r.format}` : ""}`;

// Wraps an agent so MSG and EMAIL are stored and sent marked as an exercise. Other templates pass through.
// The line is rebuilt from the parsed request, so the Kiro agent reads the same marked text the direct agent stores.
export function drillAgent(agent: Agent): Agent {
  return (req: Parsed, line: string) => {
    if (req.template === "MSG") {
      const text = `${MESSAGE_MARK} ${req.text}`;
      return agent({ ...req, text }, `MSG:${req.callsign}:${text}${modifiers(req)}`);
    }
    if (req.template === "EMAIL") {
      const subject = `${EXERCISE} ${req.subject}`;
      const body = `${MESSAGE_MARK} ${req.body}`;
      return agent({ ...req, subject, body }, `EMAIL:${req.to}:${subject}:${body}${modifiers(req)}`);
    }
    return agent(req, line);
  };
}
