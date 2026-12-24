/** A decision put to the player, between the sheet that shows it and the match that waits for it. For any sport. */
import type { DecisionEvent } from "../../match/engine";
import { DECISION_MS } from "./player";

/** The ring is empty this long before the time is up: who presses on the last of it is still heard. */
const LEEWAY_MS = 150;

/** What the ring shows when `left` milliseconds remain: how full it is, from 1 to 0, and the second written in it. */
export function ringAt(left: number): { full: number; second: number } {
  const full = Math.min(1, Math.max(0, (left - LEEWAY_MS) / (DECISION_MS - LEEWAY_MS)));
  return { full, second: Math.ceil((full * DECISION_MS) / 1000) };
}

/**
 * The first answer counts, and the match has it at once: what the sheet shows as taken is what is played, however long
 * it then stays on view.
 */
export class Question {
  /** What the match waits for: the option pressed, or null for the neutral one. */
  readonly answer: Promise<string | null>;
  private reply!: (id: string | null) => void;
  private taken: string | null = null;

  /** `left` is what the match itself counts, in milliseconds: the ring and the deadline are one. */
  constructor(readonly decision: DecisionEvent, readonly left: () => number) {
    this.answer = new Promise((done) => (this.reply = done));
  }

  /** An option pressed, or null when the time is up. Says the option taken: the neutral one for a press that comes too late. */
  choose(id: string | null): string {
    if (this.taken === null) {
      const heard = this.left() > 0 ? id : null;
      this.taken = heard ?? this.decision.options.find((o) => o.neutral)!.id;
      this.reply(heard);
    }
    return this.taken;
  }
}
