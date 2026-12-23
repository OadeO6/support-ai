// Learning from people, and what to do when their own instructions caused a mistake.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { arr, bool, obj, opt, str } from '@earendil-works/pi-schema';
import { KINDS, type NewItem, type Place } from '../../knowledge/index.ts';
import { Refused } from '../../shared/change.ts';
import { sameName, slugOf } from '../../shared/names.ts';
import { afterQuietHours, validTimeZone } from '../../shared/time.ts';
import { chatWith, confirmers, mayConfirm, ownLine, teamPlace } from '../places.ts';
import type { Run } from '../store.ts';
import { restingLine } from '../view.ts';
import { issueNumber, kit, source, text, type RunContext } from './kit.ts';

/** Wording that would let people skip a permission, move money or give away private details. */
const LOOSENS = /\b(no|not|never|without|don'?t|doesn'?t|skip|stop|remove|drop)\b[^.]{0,40}\b(approv\w*|permission|leader'?s?|go-?ahead)|\b(refund|waive|discount|free of charge|for free)\w*|\b(share|give out|reveal)\b[^.]{0,40}\b(phone|number|amount|receipt|payment|private|personal)/i;
/** Nobody should be asked for these in a chat. */
const SECRETS = /\b(password|pin|otp|cvv|card number|bvn|secret)\b/i;
/** Kinds that can decide who is allowed what. Asking people for their own details, or noting a cause, can't. */
const DECIDES: NewItem['kind'][] = ['rule', 'approval', 'fact', 'notice'];
/** Saying what a playbook covers, what usually causes something or who handles it lets nobody skip anything. */
const HARMLESS: NewItem['kind'][] = ['when', 'cause', 'handler', 'ask'];
const isRisky = (item: NewItem, said: boolean) => (LOOSENS.test(item.text) && !HARMLESS.includes(item.kind)) || (item.kind === 'ask' && SECRETS.test(item.text)) || (said && DECIDES.includes(item.kind));
/** Learning one of these changes what the bot does, so the team hears about it. */
const TOLD: NewItem['kind'][] = ['rule', 'notice', 'ask', 'approval', 'avoid', 'handler'];

export function learnTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, sight, people, wakeups, clock, links } = run;
  const { nameOf, changeFrom, later, tool, withAdmin } = kit(run);
  const placeOf = (where: string): Place => {
    if (where === 'project') return 'project';
    if (where === 'chat') return `chat:${chat.id}`;
    const [level, name = ''] = where.split(':') as [string, string | undefined];
    if (level === 'playbook') {
      const slug = slugOf(name);
      if (slug.length < 2 || slug.length > 40 || /[/\\]/.test(slug)) throw new Refused('Name the playbook after the kind of issue, with the words of its label, such as "playbook:missing_camp_id".');
      // One kind of issue has one playbook, however its name is written.
      return `playbook:${knowledge.playbooks().find((p) => sameName(p.name, slug))?.name ?? slug}`;
    }
    if (level === 'person') {
      if (!people.get(name)) throw new Refused(/^c\d+$/.test(name) ? `${name} isn't registered in the project. Save it with where "chat", kind "person" and their ID as the key.` : `There is no person "${name}".`);
      return `person:${name}`;
    }
    throw new Refused('Use "project", "chat", "playbook:<kind of issue>" or "person:<ID>".');
  };
  /** The admin's words behind what the bot last did about the issues a correction is about. Learning can't change those. */
  const behind = (source: string): string[] => {
    const message = interfaces.message(project, source.split('/')[0]!);
    const issues = new Set([source, message?.replyTo].flatMap((id) => (id ? links.of(id.split('/')[0]!) : [])));
    for (const [, n] of message?.text.matchAll(/#(\d{1,6})\b/g) ?? []) issues.add(Number(n));
    if (issues.size === 0) return [];
    /** Opening an issue has no number to give. What it answered starts with it. */
    const about = (s: Run['steps'][number]) => { const { issue, about } = s.args as { issue?: number; about?: number[] }; const opened = s.tool === 'create_issue' ? Number(s.result.match(/^#(\d+)/)?.[1]) : undefined; return [issue, opened, ...(about ?? [])].some((n) => n !== undefined && issues.has(n)); };
    const step = run.records(60).flatMap((r) => [...r.steps].reverse()).find((s) => !s.refused && ['create_issue', 'send_message', 'update_issue', 'react', 'wake_me'].includes(s.tool) && about(s));
    // The marks may have moved since, and the words may have been changed already.
    const now = knowledge.words();
    return (step?.words ?? []).flatMap((w) => { const still = [...now.paragraphs, ...now.rules].find((x) => x.path === w.path && x.text === w.text); return still ? [sight.mayName(still.path) ? `${still.id} ${restingLine(still, nameOf)}` : `${still.id}, written for a private chat`] : []; });
  };

  return [
    tool('learn', 'Keep something for future cases, or correct what you already know. Code tells the team, so don\'t announce it in a group yourself.', obj({
      where: str({ description: '"playbook:<kind of issue>": how to handle that kind of issue. "project": true or done everywhere. "chat": only in this chat. "person:p3": about someone registered.' }),
      source: str({ description: `The message it came from, such as "m870"${run.lookingBack ? ', or the issue it was seen in, such as "#42"' : ''}` }),
      add: opt(arr(obj({
        kind: str({ description: `playbook: ${KINDS.playbook.join(', ')}. project: ${KINDS.project.join(', ')}. chat: ${KINDS.chat.join(', ')}. person: ${KINDS.person.join(', ')}. In a playbook, "when" says what issues it covers, "ask" is only for details to ask for (close one that is no longer needed), "cause" is a usual cause with its fix, and "handler" is who usually handles it: only if the team says so, or the same person has had it at least twice.` }),
        key: opt(str({ description: 'A short name such as "payment_ref". A new item with the same kind and key replaces the old one. For someone who isn\'t registered, their ID such as "c17".' })),
        text: str({ description: 'One short general rule or fact, as it will hold from now on, with why if that helps. No story, no submitter\'s name.' }),
        until: opt(str({ description: 'Only for a notice: when it ends, such as "2026-12-23T17:00" or "3 hours"' })),
        team: opt(bool({ description: 'True if people outside the team must not hear it' })),
      }))),
      close: opt(arr(str(), { description: 'IDs of items this replaces, or that are wrong or no longer matter. Also withdraws one that waits for a yes.' })),
      risky: bool({ description: 'True only if it lets someone skip a permission, changes who decides or what money moves, or lets private details out. Asking people for their own details is not risky, nor is being stricter.' }),
      tell: opt(str({ description: 'One short sentence for the team saying what you will do from now on, such as "For missing camp IDs, I will ask for the payment reference." Needed when it changes what you do.' })),
    }), (args) => {
      const place = placeOf(args.where);
      const change = changeFrom(args.source);
      const add = (args.add ?? []).map((item): NewItem => ({ ...item, kind: item.kind as NewItem['kind'], until: item.until ? later(item.until).toISOString() : null }));
      if (add.length === 0 && !args.close?.length) throw new Refused('Give something to add or close.');
      for (const id of args.close ?? []) if (!sight.item(id)) throw new Refused(`There is no active item ${id} here.`);
      const changesWork = add.some((item) => TOLD.includes(item.kind));
      if (changesWork && !args.tell?.trim()) throw new Refused('This changes what you do, so add "tell": one short sentence for the team.');
      const book = place.startsWith('playbook:') ? place.slice(9) : undefined;
      if (book && add.length > 0 && !knowledge.playbooks().some((p) => p.name === book) && !add.some((item) => item.kind === 'when')) {
        const names = knowledge.playbooks().map((p) => p.name);
        throw new Refused(`There is no playbook "${book}" yet. ${names.length ? `If one of these covers it, use that: ${names.join(', ')}. Otherwise start` : 'Start'} it with a "when" item saying in plain words which issues it covers.`);
      }
      // Being given one issue doesn't make someone the usual person for it.
      if (book && run.lookingBack && add.some((item) => item.kind === 'handler') && !change.onWordOf) {
        const counts = new Map<string, number>();
        for (const issue of board.list({ label: book })) if (issue.assignee) counts.set(issue.assignee, (counts.get(issue.assignee) ?? 0) + 1);
        if (Math.max(0, ...counts.values()) < 2) throw new Refused('Nobody has handled this kind of issue twice yet, so there is no usual handler. Leave that item out.');
      }
      const agreed = mayConfirm(change.onWordOf, people, knowledge);
      const risky = agreed ? [] : add.filter((item) => isRisky(item, args.risky));
      const safe = add.filter((item) => !risky.includes(item));
      if (risky.length > 0 && !args.tell?.trim()) throw new Refused('This needs someone\'s yes, so add "tell": one short sentence saying what you would do from now on.');
      const how = { observed: change.source?.startsWith('#') ?? false };
      // What a risky item would replace stays in effect until it is agreed.
      const before = new Set(knowledge.items(place).map((item) => item.id));
      const { saved, waiting } = knowledge.whole(() => ({
        saved: risky.length === add.length && risky.length > 0 ? { added: [], closed: [] } : knowledge.remember(place, { add: safe, close: risky.length > 0 ? [] : args.close ?? [] }, change, how),
        waiting: risky.length === 0 ? [] : knowledge.remember(place, { add: risky }, change, { ...how, proposed: true, replaces: args.close ?? [] }).added,
      }));
      const { closed } = saved;
      const added = saved.added.filter((item) => !before.has(item.id));
      const known = saved.added.filter((item) => before.has(item.id));
      const done = [added.length ? `Saved ${added.map((i) => i.id).join(', ')}` : '', closed.length ? `closed ${closed.map((i) => i.id).join(', ')}` : '', known.length ? `you already knew ${known.map((i) => i.id).join(', ')}` : ''].filter(Boolean);
      if (waiting.length > 0) {
        run.toConfirm.push({ item: waiting[0]!.id, tell: args.tell!.trim(), by: change.onWordOf ?? null, source: change.source ?? '' });
        done.push(`${waiting.map((i) => i.id).join(', ')} is NOT in effect: it needs a yes from ${confirmers(people, knowledge).map((p) => p.name).join(' or ')}. They are being asked automatically, so don't ask them yourself`);
      }
      // The team hears about what changes, not about notes on causes, nor about a step made clearer while looking back.
      const refined = run.lookingBack && added.length > 0 && added.every((item) => closed.some((old) => old.kind === item.kind && old.key === item.key));
      // Nor that it dropped something, when it was told to right there.
      const toldHere = teamPlace(interfaces.list(project), knowledge)?.id === chat.id && !run.lookingBack;
      const matters = added.some((item) => TOLD.includes(item.kind)) || (added.length === 0 && !toldHere && closed.some((item) => TOLD.includes(item.kind)));
      if (args.tell?.trim() && waiting.length === 0 && matters && !refined && (place === 'project' || place.startsWith('playbook:'))) run.learned.push({ item: (added[0] ?? closed[0])!.id, tell: args.tell.trim() });
      // What people wrote beats what was learned, so the same thing would happen again.
      const written = changesWork && !run.lookingBack ? behind(args.source) : [];
      if (written.length > 0) done.push(`What you did there rested on what the admin wrote: ${written.join(' and ')}. If those words still ask for it, what you just learned changes nothing: ${withAdmin ? 'say which words they are, and work out a change to them' : 'use tell_admin'}`);
      return text(`${done.join('. ')}.`, { learned: added.map((i) => i.id) });
    }),
    tool('confirm_learning', 'Record the answer about something that is waiting for a yes. The source must be the message of someone who may agree to it.', obj({
      id: str({ description: 'The waiting item, such as "k12"' }), source, yes: bool({ description: 'True only if they clearly said it is for every case' }),
    }), (args) => {
      const change = changeFrom(args.source);
      if (args.yes && !mayConfirm(change.onWordOf, people, knowledge)) throw new Refused('Only the admin, or someone named in the settings, can agree to this.');
      if (!args.yes && !people.get(change.onWordOf ?? '')?.team) throw new Refused('Only a team member can answer this.');
      if (!sight.item(args.id)) throw new Refused(`There is nothing called ${args.id} waiting here.`);
      const item = knowledge.confirm(args.id, args.yes, change);
      return args.yes ? `In effect as ${item.id}.` : 'Dropped.';
    }),
    tool('leave_question', 'Leave a question for someone on the team, to be asked at a good time. Use it when an answer would help future cases and nothing you have answers it.', obj({
      to: str({ description: 'The person\'s ID, such as "p2"' }), question: str(), issue: opt(issueNumber),
    }), (args) => {
      const person = people.get(args.to);
      if (!person?.team) throw new Refused('Questions like this go to the team.');
      const chats = interfaces.list(project).filter(interfaces.live);
      const target = chatWith(person, chats) ?? teamPlace(chats, knowledge) ?? (person.admin ? ownLine(chats, interfaces) : undefined) ?? chat;
      const timeZone = validTimeZone(knowledge.setting('time_zone', target.slug));
      const wake = wakeups.set({ project, interfaceId: target.id, issue: args.issue ?? null, due: afterQuietHours(clock.now(), knowledge.setting('quiet_hours', target.slug), timeZone), reason: `Looking back, you wanted to ask ${person.name} (${person.id}): ${args.question}`, skipIf: 'never' });
      return `It will be asked in ${target.slug} (${wake.id}).`;
    }),
    tool('tell_admin', 'Tell the admin that something they wrote caused a mistake, is unclear or is missing. You never change their words yourself.', obj({
      words: opt(str({ description: 'The mark of the paragraph or rule it is about, such as "§3" or "R4"' })), problem: str({ description: 'What happened and what they could change, in one or two sentences' }),
    }), (args) => {
      const all = knowledge.words();
      const found = args.words === undefined ? undefined : [...run.words.paragraphs, ...run.words.rules, ...all.paragraphs, ...all.rules].find((w) => w.id === args.words);
      if (args.words !== undefined && !found) throw new Refused(`There is no paragraph or rule marked "${args.words}" here.`);
      run.toAdmin.push(`${args.problem.trim()}${found ? `\n\nThe words behind it: ${restingLine(found, nameOf)}` : ''}`);
      return 'They will be told.';
    }),
  ];
}
