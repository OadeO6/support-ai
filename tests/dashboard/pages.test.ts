// The real pages in a real browser, against a made-up project. Skipped where there is no browser or the pages aren't built.
import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import assert from 'node:assert/strict';
import { existsSync, globSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { after, before, describe, test, type TestContext } from 'node:test';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { createDashboard } from '../../src/dashboard/index.ts';
import { PASSWORD, sample } from './sample.ts';

const executablePath = process.env.CHROME ?? globSync(`${homedir()}/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell`).sort().at(-1);
const skip = !executablePath || !existsSync('web/dist/index.html') ? 'there is no browser, or the pages are not built' : false;

let browser: Browser;
before(async () => { if (!skip) browser = await chromium.launch({ executablePath: executablePath! }); });
after(async () => { await browser?.close(); });

/** A fresh project for each test, with someone signed in. */
async function open(test: TestContext, path = '', { who = 'bola', phone = false } = {}) {
  const made = await sample();
  const now = Date.now();
  made.app.clock.now = () => new Date(now);
  const server = await new Promise<Server>((ready) => { const s = serve({ fetch: createDashboard(made.app).fetch, port: 0, hostname: '127.0.0.1' }, () => ready(s)) as Server; });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const problems: string[] = [];
  const contexts: BrowserContext[] = [];
  const signIn = async (name: string, to = path) => {
    const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    contexts.push(context);
    await context.request.post(`${base}/api/sign-in`, { data: { email: `${name}@example.com`, password: PASSWORD }, headers: { origin: base } });
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text()); });
    await page.goto(`${base}/p/${made.project}${to}`);
    return page;
  };
  test.after(async () => {
    await Promise.all(contexts.map((c) => c.close()));
    const closing = made.app.close(); server.close(); server.closeAllConnections(); await closing;
    assert.deepEqual(problems, [], 'the browser reported a problem');
  });
  const page = await signIn(who);
  return { ...made, page, signIn, base, server, board: made.app.board(made.project) };
}
/** Not the copy that is there for a moment while a card settles, which only the eye should see. */
const card = (page: Page, title: string) => page.locator('article:not([aria-hidden])', { hasText: title });
const drag = async (page: Page, title: string, column: string) => {
  // Waits until the card lies still.
  await card(page, title).hover({ position: { x: 60, y: 12 } });
  const from = (await card(page, title).boundingBox())!; const to = (await page.getByRole('region', { name: column, exact: true }).boundingBox())!;
  await page.mouse.down(); await page.mouse.move(from.x + 90, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 220, { steps: 12 }); await page.waitForTimeout(80); await page.mouse.up();
};
const until = async (test: () => boolean | Promise<boolean>, what: string) => { for (let i = 0; i < 100; i++) { if (await test()) return; await new Promise((r) => setTimeout(r, 30)); } assert.fail(what); };

/** Every answer of the server takes this long, as on a phone network. */
const slow = (page: Page, ms: number) => page.route('**/api/projects/**', async (route) => { if (!route.request().url().endsWith('/changes')) await new Promise((r) => setTimeout(r, ms)); await route.continue().catch(() => {}); });

describe('the pages', { skip, concurrency: 3 }, () => {
  test('dragging a card asks what it has to know: who takes it, or what fixed it, and can be undone', async (test) => {
    const t = await open(test);
    const number = t.board.list({ text: 'Refund for a place' })[0]!.number;
    const inProgress = t.page.getByRole('region', { name: 'In progress' }).getByRole('link', { name: /^Refund for a place/ });
    await drag(t.page, 'Refund for a place', 'In progress');
    await inProgress.waitFor();
    await t.page.getByPlaceholder(/^Assign #/).waitFor();
    await t.page.keyboard.press('Escape');
    await t.page.getByRole('region', { name: 'New', exact: true }).getByText('Refund for a place').waitFor();
    assert.equal(t.board.get(number)!.status, 'new', 'Escape puts it back');
    await drag(t.page, 'Refund for a place', 'In progress');
    await t.page.getByPlaceholder(/^Assign #/).fill('fem');
    assert.equal(t.board.get(number)!.assignee, null, 'nothing changes before someone is chosen');
    await t.page.keyboard.press('Enter');
    await until(() => t.board.get(number)!.assignee === t.team.Femi, 'it was not assigned');
    await t.page.getByText('#012 assigned to Femi').waitFor();
    await inProgress.waitFor();
    await t.page.getByPlaceholder(/^Assign #/).waitFor({ state: 'detached' });
    await drag(t.page, 'Refund for a place', 'Resolved');
    await t.page.getByText(/Still waiting for approval, from Musa Bello\. Resolving ends this\./).waitFor();
    await t.page.getByLabel(/What fixed it/).fill('Paid back');
    await t.page.getByRole('dialog').getByRole('button', { name: 'Resolve' }).click();
    await until(() => t.board.get(number)!.resolution === 'Paid back', 'it was not resolved');
    await t.page.getByRole('button', { name: 'Undo' }).click();
    await until(() => t.board.get(number)!.status === 'in_progress' && t.board.get(number)!.waiting.length === 1, 'undo did not bring it back');
  });

  test('what someone writes is never lost when somebody else changes the same text', async (test) => {
    const t = await open(test);
    const { main } = t as { main: number };
    await t.page.goto(`${t.base}/p/${t.project}/issues/${main}`);
    await t.page.getByRole('region', { name: 'Attachments' }).waitFor();
    await t.page.getByText('Ada paid for her place on Friday').click();
    const box = t.page.getByRole('textbox', { name: 'description' });
    await box.fill('My own words.');
    // Something else on the issue changes: that must not stand in the way. Then the text itself does.
    t.board.update(main, { urgent: true }, { actor: { kind: 'person', personId: t.team.Tunde! } });
    t.board.update(main, { description: 'Tunde wrote this.' }, { actor: { kind: 'person', personId: t.team.Tunde! } });
    await t.page.getByRole('button', { name: 'Save' }).click();
    await t.page.getByText('Somebody changed this while you were writing').waitFor();
    await t.page.getByText('Tunde wrote this.').waitFor();
    assert.equal(await box.inputValue(), 'My own words.');
    await box.fill('Tunde wrote this. My own words.');
    await t.page.getByRole('button', { name: 'Save' }).click();
    await until(() => t.board.get(main)!.description[0]!.text === 'Tunde wrote this. My own words.', 'it was not saved');
    await t.page.getByRole('heading', { level: 1 }).click();
    t.board.update(main, { urgent: false }, { actor: { kind: 'person', personId: t.team.Tunde! } });
    await t.page.getByRole('textbox', { name: 'title' }).fill('A better title');
    await t.page.keyboard.press('Enter');
    await until(() => t.board.get(main)!.title === 'A better title', 'another change to the issue stood in the way');
  });

  test('a change shows on every open page, and a note that could not be sent stays in its box', async (test) => {
    const t = await open(test, '/issues/8');
    const tunde = await t.signIn('tunde', '');
    await card(tunde, 'Stuck at the gate').waitFor();
    t.board.create({ title: 'Something new', submitter: { id: null, name: 'Zed' } }, { actor: { kind: 'bot' }, source: 'm999' });
    await card(tunde, 'Something new').waitFor();
    await t.page.getByRole('textbox', { name: 'A note for the team' }).fill('Musa said yes on the phone.');
    await t.page.route('**/notes', (route) => route.abort());
    await t.page.getByRole('button', { name: 'Add note' }).click();
    await t.page.getByRole('alert').getByText('No connection').waitFor();
    assert.equal(await t.page.getByRole('textbox', { name: 'A note for the team' }).inputValue(), 'Musa said yes on the phone.');
    await t.page.unroute('**/notes');
    await t.page.getByRole('button', { name: 'Try again' }).click();
    await until(() => t.board.notes(8).some((n) => n.text === 'Musa said yes on the phone.'), 'the note was not saved');
  });

  test('two people at one issue: nothing either of them wrote is overwritten or lost', async (test) => {
    const t = await open(test, '/issues/10');
    const { page } = t;
    const by = { actor: { kind: 'person' as const, personId: t.team.Tunde! } };
    const warning = page.getByText('Somebody changed this while you were writing');
    // The page shows the other title at once, and still knows which one the person started from.
    await page.getByRole('heading', { level: 1 }).click();
    await page.getByRole('textbox', { name: 'title' }).fill('What Bola wrote');
    t.board.update(10, { title: 'What Tunde wrote' }, by);
    await until(async () => (await page.title()).includes('What Tunde wrote'), 'the page did not hear of it');
    await page.keyboard.press('Enter');
    await warning.waitFor();
    assert.equal(t.board.get(10)!.title, 'What Tunde wrote');
    await page.getByRole('button', { name: 'Cancel' }).click();
    // A list in the text is not a change of it.
    await page.getByRole('button', { name: 'Change the description' }).focus();
    await page.keyboard.press('Enter');
    const box = page.getByRole('textbox', { name: 'description' });
    await box.fill(`${await box.inputValue()}\n\nThey come by bus.`);
    t.board.update(10, { urgent: true }, by);
    await page.getByRole('button', { name: 'Save' }).click();
    await until(() => t.board.get(10)!.description.at(-1)!.text === 'They come by bus.', 'something else on the issue stood in the way');
    await slow(page, 250);
    await page.getByRole('checkbox', { name: 'Ali Musa' }).click();
    await page.getByRole('checkbox', { name: 'Ruth Musa' }).click();
    await until(() => ['Ali Musa', 'Ruth Musa'].every((name) => t.board.get(10)!.description.some((w) => w.text === `- [x] ${name}`)), 'one of the ticks was lost');
    await page.getByRole('button', { name: 'Change labels' }).click();
    for (const label of ['Payment', 'Room']) await page.getByRole('option', { name: new RegExp(`^${label}`) }).click();
    await until(() => ['Payment', 'Room'].every((l) => t.board.get(10)!.labels.includes(l)), 'one of the labels was lost');
  });

  test('a detail somebody corrected is not put back by someone changing something else about it', async (test) => {
    const t = await open(test, '/issues/8');
    const { page } = t;
    await page.getByRole('button', { name: /^Amount/ }).click();
    await page.getByLabel('What it says').waitFor();
    t.board.update(8, { details: { set: [{ label: 'Amount', value: '54,000' }] } }, { actor: { kind: 'person', personId: t.team.Tunde! } });
    await until(async () => await page.getByLabel('What it says').inputValue() === '54,000', 'the open box still shows the old value');
    await page.getByRole('switch', { name: /Only for the team/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await until(() => t.board.get(8)!.details.some((d) => d.value === '54,000' && d.team), 'the old value came back');
  });

  test('words that were not sent are there again after closing, going on, and going back', async (test) => {
    const t = await open(test);
    const { page } = t;
    await card(page, 'Stuck at the gate').getByRole('link').click();
    const panel = page.getByRole('complementary', { name: 'Issue' });
    const note = panel.getByRole('textbox', { name: 'A note for the team' });
    await note.fill('A long note');
    await panel.getByText('Stuck at the gate').first().waitFor();
    await panel.getByRole('button', { name: 'Change the description' }).focus();
    await page.keyboard.press('Enter');
    await panel.getByRole('textbox', { name: 'description' }).fill('A new description');
    await panel.getByRole('link', { name: 'Next issue' }).click();
    await until(async () => await note.inputValue() === '', 'the note went to another issue');
    await panel.getByRole('button', { name: 'Close this panel' }).click();
    await card(page, 'Stuck at the gate').getByRole('link').click();
    assert.equal(await note.inputValue(), 'A long note');
    assert.equal(await panel.getByRole('textbox', { name: 'description' }).inputValue(), 'A new description');
    // Typed while the first part is being saved.
    await slow(page, 400);
    await note.press('Control+Enter');
    await note.pressSequentially(' and more', { delay: 5 });
    await until(async () => await note.inputValue() === 'and more', 'what was typed meanwhile is gone');
    await panel.getByRole('button', { name: 'Close this panel' }).click();
    await page.getByRole('button', { name: 'New issue', exact: true }).click();
    await page.getByRole('textbox', { name: 'Title' }).fill('Something long');
    await page.mouse.click(20, 850);
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'New issue', exact: true }).click();
    assert.equal(await page.getByRole('textbox', { name: 'Title' }).inputValue(), 'Something long');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'New issue', exact: true }).click();
    assert.equal(await page.getByRole('textbox', { name: 'Title' }).inputValue(), '', 'Cancel throws it away');
  });

  test('what failed is not shown as done: assigning, and one of several files', async (test) => {
    const t = await open(test);
    const { page } = t;
    await page.route('**/issues/12', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Something went wrong on the server."}' }) : route.continue()));
    await card(page, 'Refund for a place').getByRole('button', { name: /Assign #012/ }).click();
    await page.getByRole('option', { name: /^Femi/ }).click();
    await page.getByText('Something went wrong on the server.').waitFor();
    await page.getByRole('region', { name: 'New', exact: true }).getByText('Refund for a place').waitFor();
    await page.goto(`${t.base}/p/${t.project}/issues/8`);
    await page.locator('input[type=file]').first().setInputFiles([{ name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.from('') }, { name: 'good.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }]);
    await page.getByText('“empty.txt” was not added. It is empty.').waitFor();
    assert.ok(t.board.files(8).some((f) => f.name === 'good.txt'));
  });

  test('a finished issue nobody had asks who when it is dropped on In progress', async (test) => {
    const t = await open(test);
    const by = { actor: { kind: 'person' as const, personId: t.team.Bola! } };
    const { number } = t.board.create({ title: 'Nobody took this one', submitter: { id: null, name: 'Zed' } }, by);
    t.board.update(number, { status: 'resolved' }, by);
    await t.page.getByRole('region', { name: 'Resolved' }).getByText('Nobody took this one').waitFor();
    await drag(t.page, 'Nobody took this one', 'In progress');
    await t.page.getByPlaceholder(/^Assign #/).fill('fem');
    assert.equal(t.board.get(number)!.status, 'resolved');
    await t.page.keyboard.press('Enter');
    await until(() => t.board.get(number)!.assignee === t.team.Femi && t.board.get(number)!.status === 'in_progress', 'it was not opened again and assigned');
  });

  test('next and previous follow the list the issue was opened from', async (test) => {
    const { page } = await open(test, '?view=mine', { who: 'tunde' });
    await page.locator('main li a').first().waitFor();
    const mine = await page.locator('main li a').allInnerTexts();
    await page.locator('main li a').last().click();
    const title = page.getByRole('complementary', { name: 'Issue' }).getByRole('heading', { level: 1 });
    for (const key of ['k', 'k', 'j', 'j', 'j']) { await title.waitFor(); assert.ok(mine.includes(await title.innerText()), `${await title.innerText()} is not in the list`); await page.locator('body').press(key); await page.waitForTimeout(80); }
  });

  test('when the access ends the page says so, and it comes back by itself after a proxy had no answer', async (test) => {
    const t = await open(test);
    const { page } = t;
    await card(page, 'Stuck at the gate').waitFor();
    let broken = true;
    await page.route('**/changes', (route) => (broken ? route.fulfill({ status: 502, body: 'Bad gateway' }) : route.continue()));
    t.server.closeAllConnections();
    const away = page.getByText(/No connection/);
    await away.waitFor({ timeout: 10_000 });
    broken = false;
    await away.waitFor({ state: 'detached', timeout: 10_000 });
    // A new password ends every session.
    await t.app.users.useLink(t.app.users.invite(), { name: 'x', email: 'x@example.com', password: 'another password' });
    t.board.create({ title: 'Came after that', submitter: { id: null, name: 'Zed' } }, { actor: { kind: 'bot' }, source: 'm999' });
    await page.waitForURL(/sign-in/, { timeout: 10_000 });
  });

  test('details: a new one, asking for one, giving it, and only for the team', async (test) => {
    const t = await open(test, '/issues/10');
    const { page } = t;
    const add = async (name: string) => { await page.getByRole('button', { name: 'Add a detail' }).click(); await page.getByPlaceholder('Name of the detail').fill(name); await page.getByRole('option', { name: new RegExp(`“${name}”`) }).click(); };
    await add('Bus number');
    await page.getByRole('button', { name: 'Ask for it' }).click();
    await until(() => t.board.get(10)!.waiting.some((w) => w.what === 'Bus number'), 'it is not awaited');
    await page.getByRole('button', { name: 'Add it' }).click();
    await page.getByLabel('What it says').fill('B 14');
    await page.getByRole('switch', { name: /Only for the team/ }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await until(() => t.board.get(10)!.details.some((d) => d.value === 'B 14' && d.team) && t.board.get(10)!.waiting.length === 0, 'it was not given');
    await page.getByRole('checkbox', { name: 'Ali Musa' }).click();
    await until(() => t.board.get(10)!.description.some((w) => w.text === '- [x] Ali Musa'), 'the list was not ticked');
  });

  test('on a phone: open, assign, close with a reason, and nothing is wider than the screen', async (test) => {
    const t = await open(test, '', { phone: true });
    const { page } = t;
    await page.getByRole('link', { name: 'Refund for a place that was cancelled' }).tap();
    await page.getByRole('heading', { level: 1, name: 'Refund for a place that was cancelled' }).waitFor();
    assert.ok(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'the page scrolls sideways');
    await page.getByRole('button', { name: 'Assign' }).tap();
    await page.getByRole('option', { name: /^Me/ }).tap();
    await until(() => t.board.get(12)!.assignee === t.team.Bola, 'it was not assigned');
    await page.getByRole('button', { name: 'More' }).tap();
    await page.getByRole('button', { name: 'Close without a fix' }).tap();
    await page.getByRole('button', { name: 'Peter never replied' }).tap();
    await until(() => t.board.get(12)!.closeReason === 'no_reply', 'it was not closed');
    await page.getByRole('button', { name: 'Reopen' }).waitFor();
  });

  test('with the keyboard only: one stop for each thing, and closing a box gives the place back', async (test) => {
    const { page } = await open(test);
    const at = () => page.evaluate('(document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent).trim()') as Promise<string>;
    await card(page, 'Stuck at the gate').getByRole('link').focus();
    await page.keyboard.press('Tab');
    assert.match(await at(), /^Assign #015/);
    await page.keyboard.press('Tab');
    assert.equal(await at(), 'Paid for two people under one name', 'a card is not a stop of its own');
    await page.keyboard.press('Enter');
    await page.getByRole('complementary', { name: 'Issue' }).getByRole('heading', { level: 1 }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('complementary', { name: 'Issue' }).waitFor({ state: 'detached' });
    assert.equal(await at(), 'Paid for two people under one name');
    await page.goto(page.url().replace(/\/p\/pr1.*/, '/p/pr1/issues/8'));
    for (const [button, box] of [['Resolve', 'dialog'], ['Change the title', 'textbox']] as const) {
      await page.getByRole('button', { name: button, exact: true }).focus();
      await page.keyboard.press('Enter');
      await page.getByRole(box).first().waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole(box === 'textbox' ? 'button' : box, { name: button, exact: box === 'textbox' }).first().waitFor({ state: box === 'textbox' ? 'visible' : 'detached' });
      await page.waitForTimeout(100);
      assert.equal(await at(), button);
    }
  });

  test('Enter in the search opens the first issue, whichever list arrives first', async (test) => {
    const { page } = await open(test);
    await card(page, 'Stuck at the gate').waitFor();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('kola', { delay: 30 });
    await page.getByRole('option', { name: /^Kola Adu/ }).waitFor();
    await page.getByRole('option', { name: /Paid on Friday/, selected: true }).waitFor();
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { level: 1, name: /^Paid on Friday/ }).waitFor();
  });

  test('a new issue on a phone, with everything that can be said about it', async (test) => {
    const t = await open(test, '', { phone: true });
    const { page } = t;
    await page.getByRole('button', { name: 'New issue' }).tap();
    await page.getByRole('textbox', { name: 'Title' }).fill('Two people were sent to the same room');
    await page.getByRole('button', { name: /^Assign/ }).tap();
    await page.getByRole('option', { name: /^Ngozi/ }).tap();
    await page.getByRole('button', { name: /^Waiting for/ }).tap();
    await page.getByLabel('What from you?').fill('Which room is free');
    await page.getByRole('button', { name: 'Done' }).tap();
    await page.getByRole('switch', { name: 'Urgent' }).tap();
    await page.getByRole('button', { name: 'Create' }).tap();
    await page.getByRole('button', { name: 'Open', exact: true }).tap();
    await page.getByRole('heading', { level: 1, name: 'Two people were sent to the same room' }).waitFor();
    const [made] = t.board.list({ text: 'same room' });
    assert.deepEqual([made!.assignee, made!.urgent, made!.waiting.map((w) => w.what)], [t.team.Ngozi, true, ['Which room is free']]);
  });

  test('talking with the assistant: sending, taking back what it noted, a message that could not be sent, and the draft', async (test) => {
    const t = await open(test, '/assistant');
    const { page } = t;
    const knowledge = t.app.knowledge(t.project);
    const box = page.getByRole('textbox', { name: 'Message to the assistant' });
    await page.getByText('Noted: look at pictures and files').waitFor();
    await page.getByText('Noted: look at pictures').locator('..').getByRole('button', { name: 'Undo' }).click();
    await page.getByText('Taken back:').waitFor();
    assert.deepEqual(knowledge.items('project'), []);

    await page.route('**/assistant', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
    await box.fill('Who has the most open issues?');
    await page.keyboard.press('Enter');
    await page.getByText('Not sent.').waitFor();
    assert.equal(await box.inputValue(), '');
    await page.unroute('**/assistant');
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByText('Not sent.').waitFor({ state: 'detached' });
    const web = t.app.interfaces.list(t.project).find((c) => c.adapter === 'web')!;
    assert.equal(t.app.interfaces.history(t.project, web.id, { limit: 1 })[0]!.text, 'Who has the most open issues?');
    await t.app.interfaces.send(t.project, web.id, { text: 'Tunde, with three. See #8.' });
    await page.getByRole('link', { name: '#008', exact: true }).last().waitFor();

    const draft = page.getByRole('region', { name: 'Draft', exact: true });
    await draft.getByRole('region', { name: 'Support group, rule set' }).getByRole('button', { name: 'Leave out' }).click();
    await draft.getByRole('heading', { name: 'Draft, 1 change' }).waitFor();
    await page.locator('[data-sonner-toast]', { hasText: 'Left out' }).getByRole('button', { name: 'Undo' }).click();
    await draft.getByRole('heading', { name: 'Draft, 2 changes' }).waitFor();
    await draft.getByRole('region', { name: 'Support group, rule set' }).getByRole('button', { name: 'Leave out' }).click();
    await draft.getByRole('heading', { name: 'Draft, 1 change' }).waitFor();
    await draft.getByRole('button', { name: 'Discard' }).click();
    await draft.getByRole('button', { name: 'Keep it' }).click();
    await draft.getByRole('button', { name: 'Accept' }).click();
    await page.getByText('You accepted 1 change', { exact: true }).waitFor();
    assert.match(knowledge.read('interfaces/support-group/instructions.md')!, /or Tunde between 22:00 and 7:00/);
    assert.equal(knowledge.read('interfaces/support-group/rules.md'), undefined);
    // What it quoted keeps its place, although the words have changed.
    await page.getByRole('blockquote').getByText('Support group, instruction set, as it was then').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Work out a change' }).count(), 0);
  });

  test('what someone had not sent waits for them alone, when the session ends and somebody else signs in', async (test) => {
    const t = await open(test, '/issues/8');
    const { page } = t;
    await page.getByRole('textbox', { name: 'A note for the team' }).fill('Only Bola should see this');
    const signIn = async (name: string) => {
      await page.waitForURL(/sign-in/, { timeout: 10_000 });
      await page.getByLabel('Email').fill(`${name}@example.com`);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByRole('heading', { level: 1, name: /^Paid on Friday/ }).waitFor();
      return page.getByRole('textbox', { name: 'A note for the team' }).inputValue();
    };
    const end = async () => { await page.context().clearCookies(); t.board.update(8, { urgent: !t.board.get(8)!.urgent }, { actor: { kind: 'bot' }, source: 'm999' }); await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); t.server.closeAllConnections(); };
    await end();
    assert.equal(await signIn('tunde'), '');
    await end();
    assert.equal(await signIn('bola'), 'Only Bola should see this');
  });

  test('the assistant beside another page, and finding something that was said', async (test) => {
    const { page } = await open(test);
    await card(page, 'Stuck at the gate').waitFor();
    await page.getByRole('button', { name: 'The assistant beside this page' }).click();
    const panel = page.getByRole('complementary', { name: 'Assistant' });
    await page.keyboard.type('Half a question');
    assert.equal(await panel.getByRole('textbox', { name: 'Message to the assistant' }).inputValue(), 'Half a question', 'the box has the cursor');
    await panel.getByRole('button', { name: 'Review the draft' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await panel.getByRole('link', { name: 'Open in full' }).click();
    await panel.waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('textbox', { name: 'Message to the assistant' }).inputValue(), 'Half a question');
    await page.getByRole('button', { name: 'Search in this conversation' }).click();
    await page.keyboard.type('forwarded picture');
    await page.getByRole('option', { name: /forwarded picture/ }).first().waitFor();
    await page.keyboard.press('Enter');
    await until(async () => /forwarded picture/.test(String(await page.evaluate('document.activeElement.textContent'))), 'it did not go to the message');
  });

  test('the assistant belongs to the admin: a team member has no such page and no bar for it', async (test) => {
    const { page } = await open(test, '/assistant', { who: 'tunde', phone: true });
    await page.getByRole('heading', { name: 'Stuck at the gate' }).waitFor();
    assert.doesNotMatch(page.url(), /assistant/);
    assert.equal(await page.getByRole('navigation', { name: 'Pages' }).count(), 0);
  });

  test('joining with a link, signing out, and signing in again', async (test) => {
    const t = await open(test);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    await page.goto(`${t.base}/join/${t.app.users.invite(t.team.Chuka)}`);
    await page.getByRole('heading', { name: 'Join Lakeside Camp' }).waitFor();
    await page.getByLabel('Email').fill('chuka@example.com');
    await page.getByLabel('Password', { exact: true }).fill('a long password');
    await page.getByRole('button', { name: 'Create account and join' }).click();
    await page.getByRole('button', { name: 'Chuka Obi' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email').fill('chuka@example.com');
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByText("That email and password don't go together.").waitFor();
    await page.getByLabel('Password', { exact: true }).fill('a long password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await card(page, 'Stuck at the gate').waitFor();
    await context.close();
  });
});
