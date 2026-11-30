// The first line a browser ever keys gets one automatic second try when the link spoils it. The home card and the radio room share this rule.
import { isLinkFailure } from "@/lib/console";
import { takeFirstSend } from "@/lib/session";

// Call once per answered exchange that is not itself the second try. It consumes the visitor's one first-send allowance, so a good first line uses it up too.
export function shouldKeyAgain(result: { status: string; reply: string }, alreadyRetried: boolean): boolean {
  return !alreadyRetried && takeFirstSend() && isLinkFailure(result);
}
