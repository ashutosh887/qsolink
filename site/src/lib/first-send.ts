// When the room keys a line again by itself after the link spoils it. Guided buttons (home scenarios, missions) get up to two re-keys; any other line gets one, and only if it is the first line this browser ever keys.
import { isLinkFailure } from "@/lib/console";
import { takeFirstSend } from "@/lib/session";

export const GUIDED_RETRIES = 2;
export const FADED_NOTE = "The link faded; keyed it again.";

// `attempt` counts the re-keys already made for this line. The first attempt always consumes the browser's one first-send allowance, so a good first line uses it up too.
export function shouldKeyAgain(result: { status: string; reply: string }, attempt: number, guided: boolean): boolean {
  const first = attempt === 0 && takeFirstSend();
  if (!isLinkFailure(result)) return false;
  return guided ? attempt < GUIDED_RETRIES : first;
}
