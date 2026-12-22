export type Actor = { kind: 'bot' } | { kind: 'person'; personId: string } | { kind: 'system' };

/** Who made a change, on whose word, and where it came from. Required for every change. */
export type Change = {
  actor: Actor;
  /** The person whose message or click led to this. Code sets it from the source; the AI never supplies it. */
  onWordOf?: string;
  /** 'm870' for a chat message, or 'dashboard'. */
  source?: string;
};

/** A change that was refused. The message is shown to the AI or the person, so say what to do instead. */
export class Refused extends Error {}
