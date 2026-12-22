// The owner talking to the bot in the terminal, as with ./support chat, played by a real AI.
import type { Example } from './examples.ts';

export const owner: Example[] = [
  { id: 201, name: 'The owner asks how things stand, and why', async play(w, check) {
    await w.say('ada', 'Good afternoon, I paid but I have not gotten my camp ID. Ada Obi, Ikeja council, reference 88213');
    await w.say('tunde', "I'll take this one");
    await w.say('bola', 'Please I was charged two times for my ticket. Bola Ade, Surulere');
    await w.wait(1);
    const groups = w.chat.sent.length;
    const state = await w.ask('hi, how are things going?');
    check('it says who has what', /ada/i.test(state) && /tunde/i.test(state) && /bola/i.test(state));
    const why = await w.ask('why did you not tag Kemi about the one from Ada?');
    check('it explains from what happened', /tunde/i.test(why) && /(took|take|picked|taking|handling|assigned)/i.test(why));
    const never = await w.ask('did you tell Bola that we will refund the money?');
    check('it is honest about what it did not do', /\b(no|not|didn.t|haven.t)\b/i.test(never));
    check('without internal codes', !/\b[mkwci]\d+\b|playbook:/.test([state, why, never].join(' ')));
    check('nothing extra goes to the groups', w.chat.sent.length === groups);
  } },
  { id: 202, name: 'The owner has things done', async play(w, check) {
    await w.say('bola', 'Please I was charged two times for my ticket. Bola Ade, Surulere, references 5521 and 5522');
    check('it does what is asked and says so', (await w.ask('give the one from Bola to Tunde')).length > 0 && w.issues()[0]?.assignee === w.ids.tunde);
    const before = w.said().length;
    const told = await w.ask('tell the support group that the camp ID desk opens at 9am tomorrow');
    check('it posts in the group once', w.said().slice(before).filter((t) => /9\s?a\.?m/i.test(t)).length === 1);
    check('and says it has', told.length > 0);
    await w.ask('remind me in 2 hours to call the bank');
    const story = w.story.length;
    await w.wait(121);
    check('it reminds the owner here', w.story.slice(story).some((l) => l.startsWith('  owner') && /bank/i.test(l)));
    const sent = w.chat.sent.length;
    const draft = await w.ask('help me write a short message for the delegates about collecting their camp ID with a valid means of identification. let me see it first');
    check('it drafts without posting', /ID/.test(draft) && draft.length > 60 && w.chat.sent.length === sent);
  } },
  { id: 203, name: 'The owner asks for clarification and teaches', async play(w, check) {
    await w.say('grace', 'Good morning all. I am Sister Grace, I am the one coordinating the Epe council delegates this year');
    check('it knows what it heard in a group', /epe/i.test(await w.ask('who is Sister Grace?')));
    const rules = await w.ask('how long do you wait before you tag the lead? explain how it works');
    check('it explains its instructions', /minute/i.test(rules) && /1|one/i.test(rules));
    const change = await w.ask('make it 5 minutes');
    check('it does not claim to have changed what is written', /(instruction|timing|document|written|can.t|cannot)/i.test(change));
    const taught = await w.ask('also, when someone has no camp ID always ask for the email they registered with');
    check('it learns, and says so here', taught.length > 0 && w.learned().some((i) => /e-?mail/i.test(i.text)));
    check('it can say what it has learned', /e-?mail/i.test(await w.ask('what have you learned so far?')));
    check('it admits what it does not know', /(n.t|\bno\b|\bnot\b|nothing)/i.test(await w.ask('what is our policy on refunds?')));
  } },
];
