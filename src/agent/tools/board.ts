// The issue board, and the memory of each issue.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { arr, bool, int, obj, oneOf, opt, str } from '@earendil-works/pi-schema';
import type { IssuePatch, NewDetail, NewWait } from '../../board/index.ts';
import { KINDS, type Knowledge } from '../../knowledge/index.ts';
import { Refused, type Change } from '../../shared/change.ts';
import { alike, sameName } from '../../shared/names.ts';
import { playbookText } from '../view.ts';
import { because, issueNumber, issueText, kit, source, text, type RunContext } from './kit.ts';

const memoryItems = arr(obj({
  kind: oneOf([...KINDS.issue], { description: 'conflict: things that disagree. ruling: a decision and who made it. tried: attempted and the result. person: how to treat them. ref: another issue or lesson. next: what should happen next. cause and fix: once solved.' }),
  key: opt(str({ description: 'Required for ref: what it points to, such as "#31" or "k7". Otherwise a short name, so a newer item replaces this one.' })),
  text: str({ description: 'Short and complete. For ref, why it matters.' }),
  claim: opt(bool({ description: 'True if only someone\'s word' })),
  team: opt(bool({ description: 'True if submitters must not hear it' })),
}));
const approver = opt(str({ description: 'With an approval that is needed: who must give it, as an ID or in words' }));
/** What the board shows people. The same in a new issue and in a changed one. */
const boardParts = {
  labels: opt(arr(str(), { description: 'What kind of issue it is, in one or two labels such as "Camp ID". Replaces the present ones.' })),
  details: opt(arr(obj({
    label: str({ description: 'Short and general, such as "Payment reference"' }), value: str({ description: 'Only the fact. Who said it, or where it was seen, is shown beside it.' }),
    from: opt(str({ description: 'The file or message it is in, if that isn\'t the source, such as "f12"' })),
    team: opt(bool({ description: 'True if people outside the team must not hear it' })),
  }), { description: 'Facts that are known. One with the same label replaces the old value.' })),
  needed: opt(arr(obj({ label: str({ description: 'The detail that is missing, under the label it will have' }), who: opt(str({ description: 'Who must give it, as an ID. Leave out for whoever reported the issue.' })) }))),
  waits_for: opt(arr(obj({ what: str({ description: 'Anything else it can\'t go on without, in a few words' }), who: str({ description: 'Who it depends on: an ID, or words such as "the bank"' }) }))),
  files: opt(arr(obj({ file: str({ description: 'Such as "f12"' }), says: str({ description: 'What is in it, in one line for the team, such as "Receipt, 11 June, in the name Kola Obi"' }) }))),
};

export function boardTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, sight, people, look } = run;
  const { changeFrom, checkReason, used, linkSource, tool } = kit(run);
  const remember = (issue: number, items: Parameters<Knowledge['remember']>[1], change: Change) => {
    const { added, closed } = knowledge.remember(`issue:${issue}`, items, change);
    if (added.length || closed.length) {
      board.record(issue, { action: 'memory', before: closed.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`), after: added.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`) }, change);
    }
  };
  type Parts = { labels?: string[]; details?: { label: string; value: string; from?: string; team?: boolean }[]; needed?: { label: string; who?: string }[]; waits_for?: { what: string; who: string }[] };
  /** People are named by their IDs. Anything else is kept as words. */
  const whoIs = (who: string | undefined) => {
    if (who === undefined || !/^[cp]\d+$/.test(who)) return who;
    if (!people.get(who) && !interfaces.contact(project, who)) throw new Refused(`There is no person ${who}.`);
    return who;
  };
  const toBoard = (args: Parts, source: string): { details: NewDetail[]; waiting: NewWait[] } => ({
    details: (args.details ?? []).map(({ label, value, from, team }) => {
      // A reaction keeps who reacted, so a yes from someone outside the team never passes for the word of whoever wrote the message.
      const place = from ?? source;
      const known = place.startsWith('f') ? sight.file(place) !== undefined : place.startsWith('m') && sight.message(place) !== undefined && interfaces.saidBy(project, place) !== undefined;
      if (!known && from !== undefined) throw new Refused(`"${place}" isn't a message or file "${label}" can come from.`);
      return { label, value, from: known ? place : null, ...(team !== undefined && { team }) };
    }),
    waiting: [
      ...(args.needed ?? []).map(({ label, who }): NewWait => ({ kind: 'detail', what: label, ...(who !== undefined && { who: whoIs(who)! }) })),
      ...(args.waits_for ?? []).map(({ what, who }): NewWait => ({ kind: 'other', what, who: whoIs(who)! })),
    ],
  });
  /** New words that look like ones in use, for the AI to think about. Only it can tell whether they mean the same. */
  const newWords = (args: Parts, before: { labels: string[]; details: string[] }) => {
    const hint = (kind: string, given: string[], known: string[]) => given.filter((g) => !known.some((k) => sameName(g, k))).flatMap((g) => { const near = alike(g, known); return near.length ? [`"${g}" is a new ${kind}. If it means the same as ${near.map((n) => `"${n}"`).join(' or ')}, use that instead.`] : []; });
    return [...hint('label', args.labels ?? [], before.labels), ...hint('detail label', [...(args.details ?? []), ...(args.needed ?? [])].map((d) => d.label), before.details)].join('\n');
  };
  const approvalFrom = (who: string | undefined): NewWait[] => [{ kind: 'approval', what: 'Approval', ...(who !== undefined && { who: whoIs(who)! }) }];
  const inUse = () => ({ labels: board.labels().map((l) => l.label), details: board.detailLabels().map((l) => l.label) });
  /** The issue is saved by now, so whatever can't be added to it is reported beside it, never as a refusal of the whole. */
  const alsoTry = (parts: (() => void)[]): string => {
    const problems = parts.flatMap((part) => { try { part(); return []; } catch (error) { if (error instanceof Refused) return [error.message]; throw error; } });
    return problems.length ? `The issue is saved. Only this part was not: ${problems.join(' ')}` : '';
  };
  const describing = (issue: number, files: { file: string; says: string }[] | undefined, change: Change) => (files ?? []).map(({ file, says }) => () => {
    const known = sight.file(file);
    if (!known) throw new Refused(`There is no file "${file}" here.`);
    board.addFile(issue, known, change);
    board.describeFile(issue, file, says, change);
  });
  /** Playbooks shown so far in this run, so one isn't repeated each time. */
  const withPlaybook = (labels: string[], number: number, hints: string) => {
    const books = knowledge.playbooks().filter((p) => labels.some((label) => sameName(p.name, label)));
    return [issueText(run, number), ...books.map((p) => playbookText(p.name, knowledge, look.timeZone)), hints].filter(Boolean).join('\n\n');
  };

  return [
    tool('create_issue', 'Put a new issue on the board. Files in the message are attached automatically. Search first, unless you already know it is new.', obj({
      source, because,
      title: str({ description: 'A few plain words that say what is wrong, such as "Paid, but no camp ID"' }),
      description: str({ description: 'What the problem is, in a few plain sentences that make sense to someone who never saw the chat' }),
      ...boardParts,
      submitter: opt(str({ description: 'The ID of the person with the problem, if it is not whoever wrote the message' })),
      urgent: opt(bool()),
      needs_approval: opt(bool({ description: 'True if a past case, your instructions or a rule says someone must allow it' })),
      approver,
      separate: opt(bool({ description: 'True if this message holds another problem of the same kind, besides the one you already opened from it' })),
      memory: opt(memoryItems),
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const message = interfaces.message(project, args.source.split('/')[0]!);
      const contact = args.submitter ? (interfaces.contact(project, args.submitter) ?? interfaces.contacts(project).find((c) => c.person?.id === args.submitter)) : message?.from;
      if (!contact) throw new Refused("Say whose issue this is: give the message they wrote as the source, or their ID as the submitter.");
      const before = inUse();
      const parts = toBoard(args, args.source);
      const fresh = {
        title: args.title, description: args.description, ...(args.labels && { labels: args.labels }), submitter: { id: contact.id, name: contact.name }, ...parts,
        waiting: [...parts.waiting, ...(args.needs_approval ? approvalFrom(args.approver) : [])],
        urgent: args.urgent ?? false, interfaceId: message?.interfaceId ?? chat.id, ...(args.separate && { separate: true }),
      };
      const known = args.separate ? undefined : board.already(fresh, change);
      if (known) return `Nothing new was opened. You already opened this from the same message:\n${issueText(run, known.number)}\nTo change it, use update_issue. If the message holds a second problem of this kind, say so with "separate".`;
      const issue = board.create(fresh, change);
      linkSource(args.source, issue.number, change);
      const problems = alsoTry([...describing(issue.number, args.files, change), ...(args.memory?.length ? [() => remember(issue.number, { add: args.memory! }, change)] : [])]);
      used(args.because, issue.number);
      return text(withPlaybook(issue.labels, issue.number, [problems, newWords(args, before)].filter(Boolean).join('\n')), { issue: issue.number });
    }),
    tool('update_issue', 'Change an issue on the board. Give only what changes. Assigning, resolving, closing, confirming a detail, and clearing or approving an approval need a team member\'s message or reaction as the source.', obj({
      issue: issueNumber, source, because,
      title: opt(str()), description: opt(str({ description: 'The whole description as it should read now. What a person wrote in it must stay word for word.' })),
      ...boardParts,
      remove_details: opt(arr(str(), { description: 'Labels of details that are wrong or don\'t belong' })),
      confirm_details: opt(arr(str(), { description: 'Labels of details that a team member just said are right' })),
      no_longer_waits_for: opt(arr(str(), { description: 'What no longer has to be awaited, in the words shown' })),
      urgent: opt(bool()),
      status: opt(oneOf(['open', 'resolved', 'closed'])),
      close_reason: opt(oneOf(['duplicate', 'withdrawn', 'not_an_issue', 'no_reply'])),
      duplicate_of: opt(int({ minimum: 1 })),
      resolution: opt(str({ description: 'What fixed it, when resolving' })),
      assignee: opt(str({ description: 'A team member\'s ID such as "p2", or "nobody"' })),
      add_helper: opt(str({ description: 'A team member\'s ID' })),
      approval: opt(oneOf(['none', 'needed', 'approved'])), approver,
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const issue = board.get(args.issue);
      if (!issue) throw new Refused(`There is no issue #${args.issue}.`);
      // Texts and labels are given back whole, so what someone wrote meanwhile would be lost without a word.
      const seen = run.shown.get(args.issue);
      if ((args.description !== undefined || args.labels !== undefined) && seen !== undefined && seen !== issue.version) throw new Refused(`#${args.issue} was changed by someone else after you read it, so nothing was saved. It is now:\n${issueText(run, args.issue)}`);
      const parts = toBoard(args, args.source);
      const patch: IssuePatch = {
        title: args.title, description: args.description, labels: args.labels, urgent: args.urgent, closeReason: args.close_reason, duplicateOf: args.duplicate_of,
        resolution: args.resolution, ...(args.approval !== 'needed' && { approval: args.approval }), status: args.status === 'open' ? 'new' : args.status,
        details: { set: parts.details, remove: args.remove_details ?? [], confirm: args.confirm_details ?? [] },
        waiting: { add: [...parts.waiting, ...(args.approval === 'needed' ? approvalFrom(args.approver) : [])], end: args.no_longer_waits_for ?? [] },
      };
      if (args.assignee !== undefined) patch.assignee = args.assignee === 'nobody' ? null : args.assignee;
      if (args.add_helper !== undefined && !issue.helpers.includes(args.add_helper)) patch.helpers = [...issue.helpers, args.add_helper];
      const before = inUse();
      const now = board.update(args.issue, patch, change);
      linkSource(args.source, args.issue, change);
      const problems = alsoTry(describing(args.issue, args.files, change));
      used(args.because, args.issue);
      return withPlaybook(now.labels.filter((label) => !issue.labels.includes(label)), args.issue, [problems, newWords(args, before)].filter(Boolean).join('\n'));
    }),
    tool('update_memory', 'Add or close single items in the memory of an issue, which only you see. An item with the same kind and key replaces the older one. Facts and what is missing go on the board, with update_issue.', obj({
      issue: issueNumber, source, because: opt(str()), add: opt(memoryItems), close: opt(arr(str(), { description: 'Item IDs that no longer matter, such as "i3"' })),
    }), (args) => {
      const change = changeFrom(args.source);
      if (!board.get(args.issue)) throw new Refused(`There is no issue #${args.issue}.`);
      remember(args.issue, { add: args.add ?? [], close: args.close ?? [] }, change);
      linkSource(args.source, args.issue, change, false);
      return issueText(run, args.issue);
    }),
  ];
}
