// A made-up project to look at and to test the pages with: the people and issues of the design's drawings. Everything is kept in memory.
// Run it with: node tests/dashboard/sample.ts [port] [busy|empty]
import { serve } from '@hono/node-server';
import { createModels, fauxProvider } from '@earendil-works/pi-ai';
import { openApp } from '../../src/app.ts';
import { openStore, type Run } from '../../src/agent/store.ts';
import { waitKey } from '../../src/board/index.ts';
import { createDashboard } from '../../src/dashboard/index.ts';
import type { Change } from '../../src/shared/change.ts';
import { fakeChat } from '../helpers.ts';

const MINUTE = 60_000; const HOUR = 60 * MINUTE; const DAY = 24 * HOUR;
export const PASSWORD = 'a long password';

export async function sample(kind: 'usual' | 'busy' | 'empty' = 'usual') {
  const start = Date.now();
  let time = start;
  const clock = { now: () => new Date(time) };
  const ago = (ms: number) => { time = start - ms; };
  // The assistant is not started, so nothing here ever calls an AI.
  const pretend = fauxProvider({ provider: 'pretend', api: 'pretend' });
  const models = createModels();
  models.setProvider(pretend.provider);
  const app = openApp({ models, modelOrder: [`pretend/${pretend.getModel().id}`], clock });
  const chat = fakeChat();
  await app.interfaces.addAdapter(chat.adapter);
  const bola = await app.users.signUp({ name: 'Bola Ade', email: 'bola@example.com', password: PASSWORD });
  const { id: project } = app.projects.create({ name: 'Lakeside Camp', botName: 'Lake' }, bola);
  app.projects.create({ name: 'Harvest Fair', botName: 'Assistant' }, bola);
  const people = app.projects.people(project);
  const team = Object.fromEntries(['Tunde Alli', 'Ngozi Okoro', 'Femi Cole', 'Musa Bello', 'Amara Nwosu', 'Chuka Obi', 'Dayo Balogun', 'Efe Okafor', 'Fatima Sule', 'Gbenga Ojo', 'Hadiza Umar', ...(kind === 'busy' ? Array.from({ length: 13 }, (_, i) => `Helper ${i + 1}`) : [])].map((name) => [name.split(' ')[0]!, people.add({ name, team: true }).id]));
  team.Bola = people.list().find((p) => p.admin)!.id;
  const tunde = await app.users.useLink(app.users.invite(team.Tunde), { name: 'Tunde Alli', email: 'tunde@example.com', password: PASSWORD });
  const support = app.interfaces.register({ project, adapter: 'fake', kind: 'group', chat: 'g-support', name: 'Support group' });
  app.projects.setState(project, 'published');
  const board = app.board(project);
  const by = (name: string): Change => ({ actor: { kind: 'person', personId: team[name]! }, source: 'dashboard' });
  if (kind === 'empty') return { app, project, team, tunde, done: () => { time = start; } };

  let sent = 0;
  const contacts = new Map<string, string>();
  /** Someone writes in the support group, and the assistant acts on it. */
  const says = async (name: string, text: string, files: { name: string; mime: string }[] = []) => {
    await chat.say('g-support', { address: `23480100${String([...contacts.keys()].indexOf(name) + 1 || contacts.size + 1).padStart(5, '0')}`, name }, text, { at: clock.now().toISOString(), files: files.map((f) => ({ ...f, read: async () => new TextEncoder().encode(f.name) })) });
    const message = app.interfaces.history(project, support.id, { limit: 1 })[0]!;
    contacts.set(name, message.from!.id);
    return { id: message.id, change: { actor: { kind: 'bot' }, source: message.id } as Change, files: message.files };
  };
  const report = async (at: number, name: string, title: string, more: Partial<Parameters<typeof board.create>[0]> & { assignee?: string } = {}) => {
    ago(at);
    const { change } = await says(name, title);
    const { assignee, ...rest } = more;
    const { number } = board.create({ title, submitter: { id: contacts.get(name)!, name }, interfaceId: support.id, ...rest }, change);
    if (assignee) board.update(number, { assignee: team[assignee]! }, by('Ngozi'));
    return number;
  };
  const detail = (what: string) => ({ kind: 'detail' as const, what });
  const approval = (who = 'Musa') => ({ kind: 'approval' as const, what: 'Approval', who: team[who]! });

  /** What the admin and the assistant said on the web, with what it did, as if an AI had done it. */
  const conversation = async () => {
    const web = app.interfaces.list(project).find((c) => c.adapter === 'web')!;
    const knowledge = app.knowledge(project);
    const store = openStore(app.db);
    const last = () => app.interfaces.history(project, web.id, { limit: 1 })[0]!.id;
    const asks = async (text: string) => { await app.web.say(project, 'Bola', text); return { actor: { kind: 'bot' }, source: last(), onWordOf: team.Bola! } as Change; };
    const answers = async (text: string, steps: Run['steps'] = [], tool = 'send_message') => {
      const startedAt = clock.now().toISOString();
      time += 20_000;
      const { id } = await app.interfaces.send(project, web.id, { text });
      store.addRun({ project, interfaceId: web.id, startedAt, endedAt: clock.now().toISOString(), model: null, saw: '', note: '', error: null, tokensIn: 0, tokensOut: 0, cost: 0, steps: [...steps, { tool, args: { text }, result: `Sent as ${id}.`, refused: false }] });
      return id;
    };
    const step = (tool: string, args: object, more: Partial<Run['steps'][number]> = {}) => ({ tool, args, result: '', refused: false, ...more });
    const words = 'If you have what we need, give the team about a minute. Often someone just picks it up. If nobody does, tag Ngozi under the person\'s message and ask who should take it.';
    knowledge.write('interfaces/support-group/instructions.md', `People write here when something about their place at the camp is wrong.\n\n${words}`, by('Bola'));

    ago(1 * DAY);
    const pictures = await asks('In the support group you asked Yusuf for the receipt, but it was already there.');
    const { added } = knowledge.remember('project', { add: [{ kind: 'rule', text: 'Look at pictures and files before asking for something' }] }, pictures);
    await answers('You\'re right. It came at 14:02 as a forwarded picture with no words, and I only looked at the text. That was my mistake, nothing in your instructions caused it.', [step('open', { id: 'support-group' }), step('open', { id: '#7' }), step('learn', { source: pictures.source }, { made: { learned: [added[0]!.id] } })]);
    ago(3 * HOUR);
    await asks('Why did you keep tagging Ngozi last night? She was asleep, and someone was stuck at the gate for hours.');
    await answers(`I tagged Ngozi at 23:14, 23:44, 00:50 and 02:20, and nobody answered until 06:40. The first time, your instructions for the Support group told me to. These are the words:\n\n> ${words}\n\nAsking three more times was my own decision. Your words say neither how often, nor what to do when Ngozi is away. Shall we change them?`, [step('open', { id: 'support-group' }), step('my_records', { chat: 'support-group' }), step('open', { id: '#15' })]);
    time += 2 * MINUTE;
    await asks('Work out a change');
    await answers('What should happen after 22:00, and how often may I ask?');
    time += MINUTE;
    await asks('Yes. Tunde is on duty after 10. Only if someone is really stuck, the rest can wait till morning.');
    await answers('Then I ask Tunde at night, twice at most. Everyone else waits until 7 and is told so. I added one rule as well, so nobody who is locked out is left without an answer.', [step('draft_instructions', {})]);
    knowledge.saveDraft({
      docs: {
        'interfaces/support-group/instructions.md': `People write here when something about their place at the camp is wrong.\n\n${words.replace('tag Ngozi', 'tag Ngozi, or Tunde between 22:00 and 7:00,')} Ask once more after 30 minutes, then leave it until somebody answers. At night, do this only when the person can't get in or has nowhere to sleep. Tell anyone else kindly that the team is back at 7:00.`,
        'interfaces/support-group/rules.md': '- Never leave someone who is locked out without an answer, at any hour.',
      },
      assumed: ['"Stuck" means the person can\'t get in, or has nowhere to sleep that night.', 'Somebody locked out gets an answer even when nobody can help yet. That became the new rule.', 'Asking twice, 30 minutes apart, is enough.'],
    });
    knowledge.draftShown(await answers('The draft', [], 'show_draft'), knowledge.draft()!.stamp);
  };

  // Finished ones first, so the open ones have the highest numbers.
  const finished: [number, string, string, string][] = [[9, 'Kola Adu', 'Payment under another name', 'Femi'], [5, 'Samuel Etim', 'Two tickets for one person', 'Tunde'], [1.4, 'Ruth Okeke', "Can't find the payment page", 'Bola'], [1.2, 'Ibrahim Lawan', 'Ticket shows the wrong dates', 'Femi'], [0.05, 'Sade Bakare', 'Lost camp ID at breakfast', 'Ngozi']];
  for (const [days, name, title, who] of finished) { const n = await report((days + 1) * DAY, name, title, { assignee: who, labels: [title.includes('ayment') ? 'Payment' : 'Camp ID'] }); ago(days * DAY); board.update(n, { status: 'resolved', resolution: 'Sorted at the desk' }, by(who)); }
  const gone = await report(4 * DAY, 'Joy Eze', 'When does the pool open?'); board.update(gone, { status: 'closed', closeReason: 'not_an_issue' }, by('Ngozi'));

  await report(6 * DAY, 'Yusuf Garba', 'Paid twice for one place', { assignee: 'Femi', labels: ['Payment'], waiting: [detail('Bank statement')] });
  // The one shown in full, step by step as it happened.
  ago(3 * DAY + 2 * HOUR);
  const first = await says('Ada Obi', 'I paid on Friday but my ticket has no camp ID', [{ name: 'Receipt.jpg', mime: 'image/jpeg' }, { name: 'Ticket email.pdf', mime: 'application/pdf' }, { name: 'PTT-20260614.ogg', mime: 'audio/ogg' }]);
  const main = board.create({
    title: 'Paid on Friday, but the ticket came without a camp ID', submitter: { id: contacts.get('Ada Obi')!, name: 'Ada Obi' }, interfaceId: support.id, labels: ['Camp ID'],
    description: "Ada paid for her place on Friday and got the ticket email that evening, but the space for the camp ID is empty. She has opened the link twice and it looks the same each time.\n\nThe receipt is in her father's name, Kola Obi, so the payment may be sitting under him. She travels with the Northside group on Saturday and needs the ID before then.",
    details: [{ label: 'Paid on', value: 'Friday 11 June', from: first.files[0]!.id }, { label: 'Amount', value: '45,000', from: first.files[0]!.id }, { label: 'Name on the receipt', value: 'Kola Obi', from: first.files[0]!.id }],
  }, first.change).number;
  for (const [i, says] of ['11 June, in the name Kola Obi', 'The camp ID space is empty'].entries()) { board.addFile(main, first.files[i]!, first.change); board.describeFile(main, first.files[i]!.id, says, first.change); }
  board.addFile(main, first.files[2]!, first.change);
  time += 7 * MINUTE; const mail = await says('Ada Obi', 'ada.obi@example.com'); board.update(main, { details: { set: [{ label: 'Registered email', value: 'ada.obi@example.com', from: mail.id }] } }, mail.change);
  time += 3 * MINUTE; const group = await says('Ada Obi', 'I travel with the Northside group'); board.update(main, { details: { set: [{ label: 'Travelling with', value: 'Northside group', from: group.id }] }, waiting: { add: [detail('Payment reference')] } }, group.change);
  time += 19 * MINUTE; board.update(main, { assignee: team.Tunde!, helpers: [team.Ngozi!] }, by('Ngozi'));
  time += 27 * MINUTE; board.addNote(main, 'Found 45,000 under Kola Obi. It has to be moved to Ada before I can make her ID, and Musa has to say yes to that.', by('Tunde')); board.update(main, { details: { confirm: ['Name on the receipt'] } }, by('Tunde'));
  time += 4 * MINUTE; board.update(main, { waiting: { add: [{ kind: 'approval', what: 'Approval to move the payment from Kola to Ada', who: team.Musa! }] } }, { ...group.change, onWordOf: team.Tunde! });
  const say = (purpose: string, match: string) => board.record(main, { action: 'said', after: { purpose, asks: board.get(main)!.waiting.filter((w) => w.what.startsWith(match)).map(waitKey), message: `x${sent++}` } }, group.change);
  say('ask_approval', 'Approval'); ago(1 * DAY + 2 * HOUR); say('ask_approval', 'Approval'); say('ask_details', 'Payment'); say('remind_details', 'Payment');
  app.knowledge(project).remember(`issue:${main}`, { add: [{ kind: 'ref', key: '#1', text: 'Also paid under the name Kola Obi' }] }, group.change);

  await report(3 * DAY + HOUR, 'Kunle Ajayi', "Can't open the ticket email", { assignee: 'Tunde', labels: ['Email'] });
  await report(2 * DAY + 5 * HOUR, 'Musa Danjuma', 'Eight people from one group have no camp IDs', { assignee: 'Ngozi', labels: ['Camp ID'], urgent: true, description: 'Their leader wrote for all of them. They arrive together tomorrow.\n\n- [x] Musa Danjuma\n- [x] Joy Eze\n- [ ] Ali Musa\n- [ ] Ruth Musa\n- [ ] Simi Alao' });
  await report(2 * DAY + 3 * HOUR, 'Chidi Eze', 'Wrong name on the ticket', { assignee: 'Tunde', labels: ['Name'], waiting: [{ kind: 'other', what: 'New ticket', who: 'Print desk' }] });
  await report(2 * DAY + HOUR, 'Peter Danladi', 'Refund for a place that was cancelled', { labels: ['Payment'], waiting: [approval()] });
  await report(1 * DAY + 3 * HOUR, 'Emeka Udo', 'Moved to another room, but the ticket still shows the old one', { labels: ['Room'], waiting: [detail('New room number')] });
  await report(2 * HOUR, 'Halima Sani', 'Paid for two people under one name', { labels: ['Payment', 'Name'], waiting: [{ kind: 'other', what: 'May two people share one payment?', who: team.Bola! }] });
  await report(18 * MINUTE, 'Grace Effiong', 'Stuck at the gate without a camp ID', { labels: ['Camp ID'], urgent: true });
  await conversation();
  if (kind === 'busy') {
    const names = Object.keys(team);
    const labels = ['Payment', 'Room', 'Transport', 'Food', 'Name', 'Sign-in'];
    for (let i = 0; i < 51; i++) await report((60 - i) * HOUR * 1.7, `Guest ${i % 17}`, ['No hot water in block C', 'The shuttle left without six people', 'Charged twice in two currencies', 'An allergy is missing from the kitchen list', 'Wants to swap places with a friend in another group'][i % 5]!, { labels: [labels[i % 6]!], ...(i % 4 && { assignee: names[i % names.length]! }), ...(i % 3 === 0 && { waiting: [i % 2 ? approval() : detail('Room plan')] }) });
  }
  return { app, project, team, tunde, main, done: () => { time = start; } };
}

if (import.meta.main) {
  const [port = '4799', kind = 'usual'] = process.argv.slice(2);
  const made = await sample(kind as 'usual');
  // From here on the clock runs, so what is done on the page happens now.
  made.app.clock.now = () => new Date();
  serve({ fetch: createDashboard(made.app).fetch, port: Number(port), hostname: '127.0.0.1' }, () => console.log(`http://127.0.0.1:${port}/p/${made.project} — bola@example.com or tunde@example.com, "${PASSWORD}"`));
}
