// What one run of the agent may touch, and what its tools share.
import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core';
import { int, str, type Static } from '@earendil-works/pi-schema';
import type { Board } from '../../board/index.ts';
import type { Interface, Interfaces } from '../../interfaces/index.ts';
import type { Knowledge, Place, Words } from '../../knowledge/index.ts';
import type { Media } from '../../media/index.ts';
import type { ProjectPeople } from '../../projects/index.ts';
import { Refused, type Change } from '../../shared/change.ts';
import { duration, localTime, type Clock } from '../../shared/time.ts';
import type { Skill } from '../../skills/index.ts';
import type { WakeUps } from '../../wakeups/index.ts';
import type { Sight } from '../sight.ts';
import type { Made, Run } from '../store.ts';
import { issueView, type Looks } from '../view.ts';

export type Links = { add(messageId: string, issue: number): void; of(messageId: string): number[] };

/** Everything one run of the agent may touch. It is built for one project and one chat, so a run can't reach another project. */
export type RunContext = {
  project: string;
  chat: Interface;
  interfaces: Interfaces;
  board: Board;
  knowledge: Knowledge;
  /** What it may see of all that. Reading goes through this, and never straight to the rest. */
  sight: Sight;
  people: ProjectPeople;
  wakeups: WakeUps;
  clock: Clock;
  media: Media;
  links: Links;
  look: Looks;
  /** Wake-ups and other events that started this run, as valid sources. */
  events: Set<string>;
  seesImages: () => boolean;
  /** Looking back over finished work: only memory can change, and a finished issue may be the source. */
  lookingBack: boolean;
  /** Someone has just written here, so an answer disturbs nobody, whatever the hour. */
  answering: boolean;
  /** The admin's words as this run was shown them, so what it points to can be checked. */
  words: Words;
  /** The skills it may use in this chat. */
  skills: Skill[];
  /** The version of each issue as this run last saw it, so it can't overwrite what another chat wrote meanwhile. */
  shown: Map<number, number>;
  /** What the bot did in this project before, in any chat, for code to look something up in. What the AI may read is in `sight`. */
  records: (limit: number) => Run[];
  /** What to tell the team it learned, and what to tell the admin about their instructions. The engine sends these. */
  learned: { item: string; tell: string }[];
  /** Risky things that need a yes. The engine asks for it, so it can't be forgotten. */
  toConfirm: { item: string; tell: string; by: string | null; source: string }[];
  toAdmin: string[];
};

export const text = (value: string, made?: Made): AgentToolResult => ({ content: [{ type: 'text', text: value }], details: made });

export const because = str({ description: 'What you are acting on: a paragraph "§3", a rule "R4", a playbook step or memory item "k7", or several with commas. Use "request" when a team member asked for exactly this, or "judgement" when nothing covers it.' });
export const source = str({ description: 'What this rests on: the message ID, such as "m870". For a reaction, the message and the person: "m870/p2". When only a wake-up led to it, its ID, such as "w5".' });
export const issueNumber = int({ minimum: 1, description: 'The issue number' });

export function issueText(run: Pick<RunContext, 'board' | 'knowledge' | 'people' | 'look' | 'interfaces' | 'project'> & Partial<Pick<RunContext, 'shown'>>, number: number): string {
  const issue = run.board.get(number);
  if (!issue) throw new Refused(`There is no issue #${number}.`);
  run.shown?.set(number, issue.version);
  return issueView({
    issue, memory: run.knowledge.items(`issue:${number}`), log: run.board.log(number), notes: run.board.notes(number), files: run.board.files(number),
    referredBy: run.knowledge.referring(`#${number}`), people: run.people, look: run.look, from: (source) => run.interfaces.saidBy(run.project, source),
  });
}

/** What the tools share: reading what the AI pointed to, and names for the chats. */
export function kit(run: RunContext) {
  const { project, chat, interfaces, board, knowledge, sight, links, clock, look } = run;
  const nameOf = (slug: string) => interfaces.list(project).find((c) => c.slug === slug)?.name;
  const chatName = (id: string) => (id === chat.id ? 'this chat' : interfaces.get(project, id)?.slug ?? 'a removed chat');
  const placeName = (place: Place) => (place.startsWith('chat:') ? chatName(place.slice(5)) : place);
  /** Turns the source the AI names into a change record. Whose word it is comes from the stored message, never from the AI. */
  const changeFrom = (id: string): Change => {
    if (run.events.has(id)) return { actor: { kind: 'bot' }, source: id };
    if (/^#\d+$/.test(id)) {
      if (!run.lookingBack) throw new Refused('Point to the message this rests on, not to an issue.');
      if (!board.get(Number(id.slice(1)))) throw new Refused(`There is no issue ${id}.`);
      return { actor: { kind: 'bot' }, source: id };
    }
    const [messageId, reactor] = id.split('/') as [string, string | undefined];
    // Looking back over finished work, it is shown messages of several chats, and any of them may be the source.
    const message = run.lookingBack ? interfaces.message(project, messageId) : sight.message(messageId);
    if (!message) throw new Refused(`"${id}" isn't a message or wake-up you can point to. Use an ID shown in the chat.`);
    let from = message.from;
    if (reactor !== undefined) {
      const reaction = message.reactions.find((r) => r.by && (r.by.id === reactor || r.by.person?.id === reactor));
      if (!reaction) throw new Refused(`${reactor} has no reaction on ${messageId}.`);
      from = reaction.by;
    }
    return { actor: { kind: 'bot' }, source: id, ...(from?.person && { onWordOf: from.person.id }) };
  };
  /** Accepts several, such as "S1, P2". `asking` allows something that waits for a yes, since asking about it is the point. */
  const checkReason = (reasons: string, asking = false) => {
    const all = reasons.split(/[,;\s]+/).filter(Boolean);
    if (all.length === 0) throw new Refused('Say in "because" what you are acting on: the mark of the words, "request" or "judgement".');
    for (const reason of all) checkOne(reason, asking);
  };
  const used = (reasons: string, issue: number) => { for (const reason of reasons.split(/[,;\s]+/)) knowledge.use(reason, issue); };
  const checkOne = (reason: string, asking: boolean) => {
    if (reason === 'request' || reason === 'judgement' || [...run.words.paragraphs, ...run.words.rules].some((w) => w.id === reason)
      || knowledge.playbooks().some((p) => p.name === reason) || run.skills.some((s) => s.name === reason)) return;
    const item = sight.item(reason);
    if (item?.state === 'active') return;
    if (item?.state === 'proposed' && asking) return;
    if (item?.state === 'proposed') throw new Refused(`${reason} is waiting for a yes, so it is not in effect yet.`);
    throw new Refused(`"${reason}" isn't a paragraph, rule, playbook or memory item here. Give the mark of the words you are following, such as "§3" or "R4", a memory item's ID, a playbook's name, "request" or "judgement".`);
  };
  /** Files go with it only when someone's message is about the issue itself, never for a note in the bot's own memory. */
  const linkSource = (id: string, issue: number, change: Change, withFiles = true) => {
    const messageId = id.split('/')[0]!;
    const message = interfaces.message(project, messageId);
    if (!message) return;
    links.add(messageId, issue);
    if (withFiles && id === messageId) for (const file of message.files) board.addFile(issue, file, change);
  };
  const chatBySlug = (slug: string | undefined): Interface => {
    if (slug === undefined || slug === chat.slug) return chat;
    const found = interfaces.list(project).find((c) => c.slug === slug);
    if (!found) throw new Refused(`There is no registered chat "${slug}". Registered: ${interfaces.list(project).map((c) => c.slug).join(', ')}.`);
    return found;
  };
  const later = (value: string): Date => {
    const length = duration(value);
    const at = length !== undefined ? new Date(clock.now().getTime() + length) : localTime(value, look.timeZone);
    if (!at) throw new Refused(`"${value}" isn't a length of time or a date and time such as "2026-12-23T17:00".`);
    return at;
  };

  function tool<S extends object>(name: string, description: string, parameters: S, execute: (args: Static<S>) => Promise<AgentToolResult | string> | AgentToolResult | string): AgentTool<any> {
    return {
      name, label: name, description, parameters,
      async execute(_id: string, args: Static<S>) {
        try {
          const result = await execute(args);
          return typeof result === 'string' ? text(result) : result;
        } catch (error) {
          if (error instanceof Refused) throw error;
          console.error(`tool ${name} failed`, error);
          throw new Error('That failed because of a technical problem, not because of what you asked.');
        }
      },
    } as AgentTool<any>;
  }
  return { withAdmin: sight.withAdmin, nameOf, chatName, placeName, changeFrom, checkReason, used, linkSource, chatBySlug, later, tool };
}
