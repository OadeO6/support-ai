// Skills, and the draft of the instructions the admin works on.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { arr, bool, obj, opt, str } from '@earendil-works/pi-schema';
import { advice, draftText, notAdded, sinceSeen, unknownNames } from '../../knowledge/index.ts';
import { Refused } from '../../shared/change.ts';
import { kit, type RunContext } from './kit.ts';

export function instructionTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, knowledge, people } = run;
  const { nameOf, changeFrom, tool } = kit(run);

  return [
    tool('read_skill', 'Read how to do something well, before you do it. Give a skill\'s name, or one of its other pages as "skill/page.md".', obj({ name: str() }), ({ name }) => {
      const [first, page = 'SKILL.md'] = name.split('/') as [string, string | undefined];
      const skill = run.skills.find((s) => s.name === first);
      if (!skill) throw new Refused(`There is no skill "${first}" here.${run.skills.length ? ` You have: ${run.skills.map((s) => s.name).join(', ')}.` : ''}`);
      const content = skill.pages[page];
      if (!content) throw new Refused(`"${first}" has no page "${page}". It has: ${Object.keys(skill.pages).join(', ')}.`);
      return content;
    }),
    tool('draft_instructions', 'Write or change the draft of the instruction sets and rule sets, and keep your notes on what the admin wants. The draft is kept until it is accepted or thrown away, and nothing in it is in effect. "open" with "draft" shows it in full.', obj({
      write: opt(arr(obj({ path: str({ description: 'Such as "instructions.md" or "interfaces/support-group/rules.md"' }), text: str({ description: 'The whole text. Empty removes it.' }) }), { description: 'New texts, or ones to write again from the start' })),
      edit: opt(arr(obj({ path: str(), old: str({ description: 'The exact words there now, without the paragraph\'s mark, and enough of them to be found only once' }), new: str() }), { description: 'Smaller changes, to what is in the draft or in effect now' })),
      leave: opt(arr(str(), { description: 'Texts to take out of the draft, so they stay as they are now' })),
      assumed: opt(arr(str(), { description: 'Everything you decided without being told, each in a few plain words. Replaces the earlier list.' })),
      notes: opt(str({ description: 'What they are after, what is settled, what is still open and what to ask next. Only you see this. Replaces the earlier notes.' })),
    }), ({ write = [], edit = [], leave = [], assumed, notes }) => {
      const docs: Record<string, string | null> = {};
      // Paragraph marks are only how the texts are shown to the AI. Any other "§" is the admin's own.
      const marks = new Set(knowledge.words().paragraphs.map((p) => p.id));
      const clean = (words: string) => words.replace(/^(\s*)(§\d+) /gm, (all, lead: string, mark: string) => (marks.has(mark) ? lead : all));
      for (const path of leave) docs[path] = null;
      for (const { path, text: content } of write) docs[path] = clean(content);
      const before = knowledge.draft();
      for (const { path, old: marked, new: changed } of edit) {
        const old = clean(marked);
        const now = docs[path] ?? before?.docs[path] ?? knowledge.read(path);
        if (!now) throw new Refused(`There is no "${path}" to change. Use write.`);
        const times = old ? now.split(old).length - 1 : 0;
        if (times !== 1) throw new Refused(`In "${path}", those words were found ${times} times, so nothing was saved. It says:\n${now}`);
        docs[path] = now.replace(old, () => clean(changed));
      }
      const draft = knowledge.saveDraft({ docs, ...(assumed && { assumed }), ...(notes !== undefined && { notes }) });
      const paths = Object.keys(draft.docs).sort();
      if (paths.length === 0) return 'Your notes are saved. Nothing is written in the draft yet.';
      const chats = interfaces.list(project).map((c) => c.slug);
      const written = (path: string) => draft.docs[path] ?? knowledge.read(path);
      const problems = [
        ...advice(paths, written), ...unknownNames(paths, written, interfaces.list(project).flatMap((c) => [c.name, c.slug]), people.list().filter((p) => p.team).map((p) => p.name)),
        ...notAdded(paths, chats).map((c) => `There is no interface "${c}" yet. What is written for it applies once one is added under that name.`),
      ];
      return [`The draft changes ${paths.join(', ')}. None of it is in effect${draft.shownIn ? '' : ', and the admin has not seen it like this'}.`, ...(problems.length ? ['Look at these again:', ...problems.map((p) => `- ${p}`)] : [])].join('\n');
    }),
    tool('show_draft', 'Show the admin exactly what the draft would change. Code writes it, so don\'t repeat it. They can only accept what they were shown.', obj({}), async () => {
      const draft = knowledge.draft();
      if (!draft || Object.keys(draft.docs).length === 0) throw new Refused('There is nothing in the draft to show.');
      if (draft.shownIn) return `They have already seen exactly this, in ${draft.shownIn}.`;
      const text = draft.seen
        ? `# Draft, what is different now\n\n${sinceSeen(draft, draft.seen, knowledge.read, nameOf)}\n\n---\n\nThe rest is as you saw it. Ask me for all of it if you want to read it again. Nothing changes until you accept it.`
        : `# Draft\n\n${draftText(draft, knowledge.read, nameOf)}\n\n---\n\nNothing changes until you accept it.`;
      const message = await interfaces.send(project, chat.id, { text });
      if (!knowledge.draftShown(message.id, draft.stamp)) return `Sent as ${message.id}, but the draft was changed while it was being sent. Show it again before asking.`;
      return `Sent as ${message.id}. They have now seen all of it. Ask, in a short message, whether it is right.`;
    }),
    tool('finish_draft', 'Put the draft into effect, or throw it away, because the admin clearly said so after seeing it.', obj({
      source: str({ description: 'Their message, such as "m870"' }), accept: bool({ description: 'True to put it into effect, false to throw it away' }),
    }), (args) => {
      const change = changeFrom(args.source);
      if (!args.accept) { knowledge.dropDraft(change); return 'Thrown away. The instructions are as they were.'; }
      return `In effect now: ${knowledge.acceptDraft(change).join(', ')}. The older versions are kept. You still see the old ones until you are next woken.`;
    }),
  ];
}
