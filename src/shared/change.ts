export type Actor = { kind: 'bot' } | { kind: 'person'; personId: string } | { kind: 'system' };

/** Who made a change, on whose word, and where it came from. Required for every change. */
export type Change = {
  actor: Actor;
  /** The person whose message or click led to this. Code sets it from the source; the AI never supplies it. */
  onWordOf?: string;
  /** 'm870' for a chat message, or 'dashboard'. */
  source?: string;
};

/** The person whose word a change rests on: the one named, or the person who made it. */
export function wordOf(change: Change): string | undefined {
  return change.onWordOf ?? (change.actor.kind === 'person' ? change.actor.personId : undefined);
}

/** A change that was refused. The message is shown to the AI or the person, so say what to do instead. */
export class Refused extends Error {}
