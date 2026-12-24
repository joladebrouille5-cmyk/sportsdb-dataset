/** What a match of any sport offers the screens: it runs by batches of events and stops on the coach's decisions. */

export type Side = "home" | "away";

/** `cards`: the ids of the cards the option concerns, the player coming on first. */
export interface DecisionOption { id: string; label: string; effect: string; neutral: boolean; cards?: string[] }
export interface DecisionEvent { t: "decision"; min: number; id: string; title: string; options: DecisionOption[] }

export interface MatchRunner<E extends { t: string; min: number }, R> {
  /** The events of the next phase; stops after a decision, or at the end. Empty once the match is over. */
  next(): E[];
  /** Answers the decision `next` stopped on; throws when there is none, or for an unknown option. */
  decide(optionId: string): void;
  readonly done: boolean;
  result(): R;
}
