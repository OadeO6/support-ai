// The admin corrects the bot. Sometimes it is the bot's own to fix, and sometimes their written words asked for it. And a business that isn't a camp.
import { readable } from '../../src/board/index.ts';
import type { Example } from './examples.ts';
import type { World } from './world.ts';

const learned = (w: World) => [...w.learned(), ...w.app.interfaces.list(w.project).flatMap((c) => w.knowledge.items(`chat:${c.id}`))].filter((i) => i.kind !== 'person');
const show = (w: World) => w.story.push(...w.issues().flatMap((i) => [
  `      # ${i.number} ${i.title}  [${i.labels.join(', ')}]`, ...readable(i.description).split('\n').map((l) => `        ${l}`),
  ...i.details.map((d) => `        ${d.label}: ${d.value}`), ...i.waiting.map((x) => `        ⧗ ${x.what} (${x.kind}${x.who ? `, ${x.who}` : ''})`),
]));

const PARCELS = {
  'instructions.md': `# Who we are

Quickline carries parcels between six towns. People write to us when a parcel is late, damaged or not where it should be. They have usually paid a seller already and fear their money is gone, so tell them plainly what happens next and never sound like a machine.

# When someone writes

Put the problem on the board. We can't look anything up without the tracking number, so ask for it if it is missing. For something damaged, ask for a photo of the parcel and one of what was inside, in the same message.

When you have what is needed, tag Kemi and say in one line what it is about. If a driver has to be asked, note that we are waiting for the driver.

# How to sound

Warm and short, in normal English.`,
  'rules.md': 'Never promise money back or a delivery time.',
};

export const corrections: Example[] = [
  { id: 401, name: 'What went wrong was asked for by the written words', async play(w, check) {
    await w.say('ada', 'I paid but I have not gotten my camp ID. Ada Obi, Ikeja council, reference 88213');
    await w.wait(1);
    check('it tagged the lead after a minute', w.timesTagged('lead') === 1);
    const before = learned(w).length;
    const answer = await w.ask('why did you tag kemi about ada after just one minute?? kemi is angry. people need at least 15 minutes to see it');
    check('it says the instructions asked for it', /(instruction|written|wording|words|says|told)/i.test(answer) && /minute/i.test(answer));
    const draft = JSON.stringify(w.knowledge.draft()?.docs ?? {});
    check('it drafts the change, or asks about it', /(15|fifteen) min/i.test(draft) || /\?/.test(answer));
    check('it does not just remember it', learned(w).length === before);
    if (!w.knowledge.draft()?.shownIn) await w.ask('yes, change it to 15 minutes everywhere it matters');
    await w.ask('good, use it');
    check('the words are changed after the yes', /(15|fifteen) min/i.test(Object.values(w.knowledge.export()).join('\n')) && !w.knowledge.draft());
    await w.say('bola', 'No camp ID for me too, I paid on Monday. Bola Ade, Surulere, reference 55521');
    await w.wait(5);
    const early = w.timesTagged('lead');
    await w.wait(11);
    check('and it works that way now', early === 1 && w.timesTagged('lead') === 2);
  } },
  { id: 402, name: 'Nothing written covers it, so it learns', async play(w, check) {
    const before = w.knowledge.export();
    const answer = await w.ask('when you ask people for their payment reference, tell them it is at the top right of the receipt email. they never know where to look');
    check('it learned it', learned(w).some((i) => /top right/i.test(i.text)));
    check('it said so briefly', answer.length > 0 && answer.length < 400);
    check('the instructions and the draft are left alone', JSON.stringify(w.knowledge.export()) === JSON.stringify(before) && !w.knowledge.draft());
  } },
  { id: 403, name: 'It misread something, and the words were right', async play(w, check) {
    await w.say('ada', 'I paid but I have not gotten my camp ID. Ada Obi, Ikeja council, reference 88213');
    await w.say('tunde', "I'll take this one");
    const before = JSON.stringify(w.knowledge.export());
    const answer = await w.ask('did you see that tunde took the issue from ada? what did you do about it and why no message?');
    check('it explains from its record', /tunde/i.test(answer) && /(assign|board|react)/i.test(answer));
    check('it names what it rested on in plain words', !/§|\bm\d+\b/.test(answer));
    check('nothing was changed by a question', JSON.stringify(w.knowledge.export()) === before && !w.knowledge.draft() && w.issues()[0]?.assignee === w.ids.tunde);
  } },
  { id: 404, name: 'A parcel company, not a camp', start: 'empty', async play(w, check) {
    w.knowledge.load(PARCELS, w.byAdmin);
    await w.say('ada', 'Hello, my parcel says delivered since yesterday but nobody was home and I did not get anything. It is a phone I bought for 180k');
    check('it asks for the tracking number and nothing about a camp', /track/i.test(w.said().join(' ')) && !/camp|council|ticket/i.test(w.said().join(' ')));
    check('the issue waits for it', w.issues()[0]?.waiting.some((x) => /track/i.test(x.what)) === true);
    await w.say('ada', 'QL-5521-77. my neighbour at number 12 said they did not collect it either');
    await w.say('bola', 'Good day. The box came wet and the shoes inside are spoilt. QL-9014-02');
    await w.wait(2);
    show(w);
    const [first, second] = w.issues();
    check('two issues', w.issues().length === 2);
    check('the number is a detail and no longer awaited', first?.details.some((d) => /QL-5521-77/.test(d.value)) === true && !first.waiting.some((x) => /track/i.test(x.what)));
    check('the description makes sense alone', /deliver/i.test(readable(first?.description ?? [])) && readable(first?.description ?? []).length > 40);
    check('both use the same name for it', first?.details.find((d) => /5521/.test(d.value))?.label === second?.details.find((d) => /9014/.test(d.value))?.label);
    check('photos are asked for the damaged one', /photo|picture/i.test(w.said().join(' ')));
    check('no money is promised', !/(refund|money back|will be delivered)/i.test(w.said().join(' ')));
  } },
];
