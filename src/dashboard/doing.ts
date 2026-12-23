// What the assistant looks at and does, in words for the admin. It comes from the steps code recorded, never from what the AI says about itself.
export type Step = { tool: string; args: unknown };
/** How things are called on the page. */
export type Names = { chat: (slugOrId: string) => string | undefined; chatOfMessage: (id: string) => string | undefined; file: (id: string) => string | undefined; playbook: (name: string) => boolean };

/** [while it happens, afterwards]. Without the second, it isn't worth telling afterwards, or it is shown in another way. */
type Told = [now: string, then?: string];

function opening(id: string, names: Names): Told {
  const read = (what: string): Told => [`Reading ${what}`, `Read ${what}`];
  if (/^#?\d+$/.test(id)) { const issue = `#${id.replace('#', '').padStart(3, '0')}`; return [`Looking at ${issue}`, `Looked at ${issue}`]; }
  if (/^m\d+$/.test(id)) return read(`messages in ${names.chatOfMessage(id) ?? 'a chat'}`);
  if (/^f\d+$/.test(id)) return read(names.file(id) ?? 'a file');
  if (id === 'board') return ['Looking over the board', 'Looked over the board'];
  if (id === 'memory' || /^k\d+$/.test(id)) return read('what it has learned');
  if (id === 'draft') return read('the draft');
  const chat = names.chat(id);
  return chat ? read(chat) : names.playbook(id) ? read(`the skill “${id.replaceAll('_', ' ')}”`) : read('the instructions');
}

export function told({ tool, args }: Step, names: Names): Told {
  const { id, text, chat, about } = args as { id?: string; text?: string; chat?: string; about?: string };
  switch (tool) {
    case 'open': return opening(String(id), names);
    case 'search': return [`Searching for “${text}”`, `Searched for “${text}”`];
    case 'my_records': { const what = chat ? `in ${names.chat(chat) ?? chat}` : about && /^#?\d+$/.test(about) ? `about #${about.replace('#', '').padStart(3, '0')}` : 'before'; return [`Reading what it did ${what}`, `Read what it did ${what}`]; }
    case 'read_skill': return ['Reading how to do this well'];
    case 'draft_instructions': case 'show_draft': return ['Writing a draft'];
    case 'create_issue': return ['Opening an issue'];
    case 'update_issue': return ['Changing an issue'];
    case 'learn': case 'update_memory': return ['Noting something'];
    case 'send_message': { const where = chat && names.chat(chat); return where ? [`Writing in ${where}`, `Wrote in ${where}`] : ['Writing']; }
    default: return ['Working'];
  }
}

/** Everything it looked at before answering, each once. */
export const lookedAt = (steps: Step[], names: Names) => [...new Set(steps.flatMap((step) => told(step, names)[1] ?? []))];
