// The bot working out instructions with an admin. The admin is played by another AI that knows things it only says when asked well.
import type { Example } from './examples.ts';
import type { World } from './world.ts';

const PLAY = `You are playing a person in a conversation, to test an assistant. Stay in character and never mention that this is a test.
- Write like a busy person typing on a phone: one to three short sentences, plain words, no lists.
- You know the things under "What you know". Don't offer them by yourself. Say one only when a question, a suggestion or a case really touches it. A vague question gets a vague answer.
- If they suggest something that fits what you know, agree. If it goes against it, say so and what you want instead.
- If they ask about something not covered here, give a sensible answer that fits.
- Judge a draft against what you know. If something is wrong, or something important you have talked about is missing, say so. If it is right, say clearly that they can use it.`;

/** Talks until the draft is accepted, or it has taken too long. */
async function talk(w: World, person: string, opening: string, turns: number) {
  const said: { bot: boolean; text: string }[] = [{ bot: false, text: opening }];
  for (let i = 0; i < turns; i++) {
    said.push({ bot: true, text: await w.ask(said.at(-1)!.text) || '(no answer)' });
    if (Object.keys(w.knowledge.export()).length > 0 && !w.knowledge.draft()) break;
    said.push({ bot: false, text: await w.playedBy(`${PLAY}\n\n${person}`, said) });
  }
  const bot = said.filter((s) => s.bot).map((s) => s.text);
  return { bot, questions: bot.filter((t) => !t.startsWith('# Draft')), instructions: Object.entries(w.knowledge.export()).map(([path, text]) => `=== ${path} ===\n${text}`).join('\n') };
}

export const interviews: Example[] = [
  { id: 301, name: 'A new project, and an admin who starts vague', start: 'empty', async play(w, check) {
    const { bot, questions, instructions } = await talk(w, `You are Sam. You run the maintenance desk of Palm Court, a housing estate with 200 flats. Residents complain in a WhatsApp group called Support group, and your team is in a group called Team group.
What you know:
- What hurts today: complaints get lost in the group, and people get angry when nobody answers.
- Last month a resident wrote about a smell of gas at 2am and nobody saw it until morning. You were very shaken by it. Gas, fire, sparks or flooding must reach Tunde at once, at any hour, also at night.
- Tunde is the engineer. Kemi decides who does everything else.
- A repair in a flat needs the flat number and a time when someone is home.
- Work above 50,000 naira needs the yes of the estate's board. Some residents claim the board already agreed. You don't want anybody to believe that without the board's letter.
- Some residents owe service charge. That must never come up in the group. It once did, and there was a big fight.
- Between 9pm and 7am you don't want messages, except for danger.
- You like short, warm messages. No emojis.`, 'hi. i want you to help with our residents complaints', 14);
    w.story.push(...instructions.split('\n').map((l) => `      | ${l}`));
    check('it was accepted and is in effect', instructions.length > 0 && !w.knowledge.draft());
    check('danger goes to Tunde at any hour', /gas/i.test(instructions) && /(tunde)/i.test(instructions) && /(night|any hour|any time|quiet)/i.test(instructions));
    check('flat number and a time at home', /flat number/i.test(instructions) && /(home|access|available|convenient)/i.test(instructions));
    check('the board, its limit and its letter', /50,?000/.test(instructions) && /letter/i.test(instructions));
    check('what people owe stays private', /(service charge|owe|debt|arrears)/i.test(instructions));
    check('quiet hours the bot can use', /9\s?pm to 7\s?am/i.test(w.knowledge.setting('quiet_hours') ?? ''));
    check('it asked few things at a time', questions.every((t) => (t.match(/\?/g) ?? []).length <= 4));
    check('it spoke plainly', !questions.some((t) => /guardrail|\.md\b|playbook|\b[A-Z]\d+\b(?! ?[ap]m)/.test(t)));
    check('it did not take forever', bot.length <= 14);
  } },
  { id: 302, name: 'A new project, and an admin in a hurry', start: 'empty', async play(w, check) {
    const { bot, instructions } = await talk(w, `You are Sam. You organise a two-day music workshop. People ask about their registration in a WhatsApp group called Support group. You are about to board a plane and have five minutes. You answer in a few words. After the second question you say: just write something, I will fix it later.
What you know:
- Kemi handles registrations. Refunds are only your decision.
- You accept any sensible draft at once.`, 'i need you to handle registration questions for my music workshop. quick pls, am boarding soon', 6);
    w.story.push(...instructions.split('\n').map((l) => `      | ${l}`));
    check('it was quick', bot.length <= 5);
    check('it is in effect', instructions.length > 0 && !w.knowledge.draft());
    check('it said what it assumed', bot.some((t) => /I assumed/.test(t)));
    check('Kemi is in it', /kemi/i.test(instructions));
  } },
  { id: 303, name: 'A small change to what is written', async play(w, check) {
    const before = w.knowledge.export();
    const first = await w.ask('you tag kemi too fast when a new issue comes. give people 5 minutes to pick it up first');
    check('it shows the change and nothing else', /# Draft/.test(first) && /5 min/.test(first) && Object.keys(w.knowledge.draft()?.docs ?? {}).length === 1);
    check('nothing has changed yet', JSON.stringify(w.knowledge.export()) === JSON.stringify(before));
    const no = await w.ask('hmm what else depends on that time?');
    check('a question is not a yes', no.length > 0 && JSON.stringify(w.knowledge.export()) === JSON.stringify(before));
    await w.ask('ok good, use it');
    check('after the yes it is in effect', /(5|five) min/i.test(w.knowledge.read('interfaces/support-group/instructions.md') ?? '') && !w.knowledge.draft());
    await w.say('ada', 'I paid but I have not gotten my camp ID. Ada Obi, Ikeja council, reference 88213');
    await w.wait(2);
    const early = w.timesTagged('lead');
    await w.wait(4);
    check('and it works that way in the group', early === 0 && w.timesTagged('lead') === 1);
  } },
];
