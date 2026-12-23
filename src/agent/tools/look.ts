// Looking things up. Everything read here comes through `sight`.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { int, obj, opt, str } from '@earendil-works/pi-schema';
import { findIssues } from '../../board/find.ts';
import type { Place } from '../../knowledge/index.ts';
import { Refused } from '../../shared/change.ts';
import { shortTime } from '../../shared/time.ts';
import type { Run } from '../store.ts';
import { issueLine, itemLine, messageLine, pdfText, plain, playbookText, runText } from '../view.ts';
import { issueText, kit, type RunContext } from './kit.ts';

export function lookTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, sight, people, look } = run;
  const { nameOf, chatName, placeName, chatBySlug, tool, withAdmin } = kit(run);

  return [
    tool('search', 'Search past and current issues, what you have learned, and old messages' + (withAdmin ? ' in every chat' : ' in this chat') + '. Use it before opening an issue, to find duplicates and similar cases.',
      obj({ text: str({ description: 'Words to look for' }) }), ({ text: words }) => {
        const issues = findIssues(board, knowledge, words, 6).map((i) => issueText(run, i.number));
        const messages = sight.search(words, 8).map((m) => messageLine(m, look));
        const items = sight.searchItems(words, 12);
        return [`Issues:\n${issues.join('\n') || 'none'}`, `Learned:\n${items.map((i) => `${placeName(i.place)} ${itemLine(i, look.timeZone)}`).join('\n') || 'none'}`, `Messages:\n${messages.join('\n') || 'none'}`].join('\n\n');
      }),
    tool('open', 'Open one thing in full: an issue "#42", a message "m870" with those around it, a file "f12", something you learned "k7" with what it replaced, a playbook by its name, or an instruction document by its path. "board" shows every open issue and those finished lately, and "memory" everything you have learned.' + (withAdmin ? ' The short name of a chat, such as "team-group", shows what was said there lately.' : ''),
      obj({ id: str(), page: opt(int({ minimum: 1, description: 'For a PDF: show this page as an image' })) }), async ({ id, page }) => {
        if (/^#?\d+$/.test(id)) {
          const number = Number(id.replace('#', ''));
          return `${issueText(run, number)}\n\nLog:\n${sight.log(number).slice(-30).map((e) => `${shortTime(e.at, look.timeZone)} ${e.action}${e.field ? ` ${e.field}` : ''}: ${plain(JSON.stringify(e.before))} → ${plain(JSON.stringify(e.after), 300)} [${e.change.source ?? ''}${e.change.onWordOf ? `, on the word of ${e.change.onWordOf}` : ''}]`).join('\n')}`;
        }
        if (id === 'board') {
          const all = board.list();
          const finished = all.filter((i) => i.status === 'resolved' || i.status === 'closed').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          const line = (i: (typeof all)[number]) => `${issueLine(i, people)} | opened ${shortTime(i.createdAt, look.timeZone)}, last change ${shortTime(i.updatedAt, look.timeZone)}`;
          const still = all.filter((i) => !finished.includes(i));
          return `Open, ${still.length}:\n${still.slice(0, 60).map(line).join('\n') || 'none'}\n\nFinished, ${finished.length}. The latest:\n${finished.slice(0, 30).map(line).join('\n') || 'none'}`;
        }
        if (id === 'memory') {
          const part = (title: string, place: Place) => { const items = sight.items(place); return items.length ? [`${title}:`, ...items.map((i) => `  ${itemLine(i, look.timeZone)}`)] : []; };
          return [
            ...part('project', 'project'), ...knowledge.playbooks().map((p) => playbookText(p.name, knowledge, look.timeZone)),
            ...sight.chats().flatMap((c) => part(`in ${chatName(c.id)}`, `chat:${c.id}`)),
            ...people.list().flatMap((p) => part(`about ${p.name}`, `person:${p.id}`)),
            ...(sight.waiting().length ? ['waiting for a yes, so not in effect:', ...sight.waiting().map((i) => `  ${placeName(i.place)} ${itemLine(i, look.timeZone)}`)] : []),
          ].join('\n') || 'You have learned nothing yet.';
        }
        if (/^m\d+$/.test(id)) {
          const message = sight.message(id);
          if (!message) throw new Refused(`There is no message ${id} in this chat.`);
          const around = [...sight.history(message.interfaceId, { before: id, limit: 4 }), message, ...sight.history(message.interfaceId, { after: id, limit: 4 })];
          return `In ${interfaces.get(project, message.interfaceId)?.slug ?? 'a removed chat'}:\n${around.map((m) => messageLine(m, look)).join('\n')}`;
        }
        if (/^f\d+$/.test(id)) {
          const found = await sight.readFile(id);
          if (!found) throw new Refused(`There is no file ${id} here.`);
          const { file, data } = found;
          if (/^image\/(png|jpeg|webp|gif)$/.test(file.mime)) {
            if (!run.seesImages()) return `${file.name} is an image, and the AI model in use right now can't see images. Ask the person to type the details you need.`;
            return { content: [{ type: 'text', text: `${plain(file.name, 80)}:` }, { type: 'image', data: Buffer.from(data).toString('base64'), mimeType: file.mime }], details: undefined };
          }
          if (file.mime === 'application/pdf') {
            const pdf = await run.media.pdf(file.id, async () => data);
            if (!pdf) return `${plain(file.name, 80)} couldn't be read. Ask the person to send it again or type the details.`;
            if (page === undefined) return pdfText(file.id, file.name, pdf, 20_000);
            if (!run.seesImages()) return "The AI model in use right now can't see images. Use the text instead.";
            const image = await run.media.page(file.id, page, async () => data);
            if (!image) throw new Refused(`Page ${page} of ${file.id} couldn't be shown. It has ${pdf.pages} pages.`);
            return { content: [{ type: 'text', text: `${file.id} page ${page} of ${pdf.pages}:` }, { type: 'image', data: Buffer.from(image).toString('base64'), mimeType: 'image/png' }], details: undefined };
          }
          if (/^text\//.test(file.mime)) return plain(Buffer.from(data).toString('utf8'), 12_000);
          return `${file.name} (${file.mime}) is saved for the team, but you can't read this kind of file yet.`;
        }
        if (/^k\d+$/.test(id)) {
          const item = sight.item(id);
          if (!item) throw new Refused(`There is nothing learned called ${id} here.`);
          const older = knowledge.history(id);
          return [`${placeName(item.place)} ${itemLine(item, look.timeZone)}, ${item.state}`, ...(older.length ? [`It replaced:\n${older.map((o) => itemLine(o, look.timeZone)).join('\n')}`] : [])].join('\n');
        }
        const lately = sight.chats().find((c) => c.slug === id);
        if (lately) return `Said lately in ${id}:\n${sight.history(lately.id, { limit: 40 }).map((m) => messageLine(m, look)).join('\n') || 'nothing yet'}`;
        if (id === 'draft' && withAdmin) {
          const draft = knowledge.draft();
          return Object.entries(draft?.docs ?? {}).map(([path, content]) => `=== ${path} ===\n${content || '(to be removed)'}`).join('\n\n') || 'Nothing has been written in the draft yet.';
        }
        if (knowledge.playbooks().some((p) => p.name === id)) return playbookText(id, knowledge, look.timeZone);
        const content = sight.text(id);
        if (!content) return `There is nothing called "${id}" yet.`;
        return content;
      }),

    tool('my_records', 'See exactly what you did before, in any chat, and why: what was new, each step, what was refused, and your private note. Use it whenever you are asked why you did or didn\'t do something, or what you have been doing.', obj({
      about: opt(str({ description: 'Only records about this issue or message, such as "#42" or "m870"' })),
      chat: opt(str({ description: 'Only records from this chat, by its short name' })),
    }), ({ about, chat: slug }) => {
      const only = slug === undefined ? undefined : chatBySlug(slug).id;
      // The list of other open issues is shown every time, so being on it doesn't make a record about that issue.
      const text = (r: Run) => `${r.saw.replace(/<other_open_issues>[\s\S]*?<\/other_open_issues>/, '')} ${JSON.stringify(r.steps)} ${r.note}`;
      const word = about?.replace(/^(\d+)$/, '#$1');
      const wanted = word && new RegExp(`${word.replace(/[^\w#]/g, '')}\\b${word.startsWith('#') ? `|"(issue|duplicate_of)":${word.slice(1)}\\b` : ''}`);
      const found = sight.records(400).filter((r) => (only ? r.interfaceId === only : wanted || r.interfaceId !== chat.id) && (!wanted || wanted.test(text(r)))).slice(0, 8);
      return found.reverse().map((r) => runText(r, r.interfaceId === 'look-back' ? 'looking back over finished work' : `in ${chatName(r.interfaceId)}`, look.timeZone, nameOf)).join('\n\n') || 'There are no records of that. You may not have been running, or it was never shown to you.';
    }),
  ];
}
