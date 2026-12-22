// Plays the camp's examples with a real AI and reports what it did.
//   npm run try                all examples
//   npm run try -- 4 5         only these
//   npm run try -- --model opencode-go/gpt-6-luna --details
import { examples } from '../../tests/live/examples.ts';
import { openWorld } from '../../tests/live/world.ts';
import { pace } from '../accounts/index.ts';
import { loadModels } from './config.ts';

const AT_ONCE = 4;
const args = process.argv.slice(2);
const details = args.includes('--details');
const named = args.indexOf('--model');
const model = named >= 0 ? args[named + 1] : undefined;
const wanted = args.filter((a, i) => /^\d+$/.test(a) && i !== named + 1).map(Number);
const { models, order, perMinute } = await loadModels(model);
const turn = perMinute ? pace(perMinute) : undefined;
const chosen = examples.filter((e) => wanted.length === 0 || wanted.includes(e.id));

let passed = 0; let total = 0; let cost = 0; let tokens = 0;
const failures: string[] = [];
const queue = [...chosen];

async function worker() {
  for (let example = queue.shift(); example; example = queue.shift()) {
    const world = await openWorld(models, order, turn);
    const checks: { name: string; ok: boolean }[] = [];
    const started = Date.now();
    let problem = '';
    try { await example.play(world, (name, ok) => checks.push({ name, ok })); } catch (error) { problem = (error as Error).message; }
    const runs = world.runs();
    cost += runs.reduce((sum, r) => sum + r.cost, 0);
    tokens += runs.reduce((sum, r) => sum + r.tokensIn + r.tokensOut, 0);
    const good = checks.filter((c) => c.ok).length;
    passed += good; total += checks.length + (problem ? 1 : 0);
    if (problem || good < checks.length) failures.push(`${example.id}. ${example.name}: ${[...checks.filter((c) => !c.ok).map((c) => c.name), problem].filter(Boolean).join('; ')}`);
    const lines = [`\n━━ ${example.id}. ${example.name}  (${Math.round((Date.now() - started) / 1000)}s, ${runs.length} runs)`, ...world.story, ...checks.map((c) => `  ${c.ok ? '✔' : '✖'} ${c.name}`)];
    if (problem) lines.push(`  ✖ stopped: ${problem}`);
    if (details || problem || good < checks.length) {
      for (const run of runs) lines.push(`    · ${run.steps.map((s) => `${s.tool}${s.refused ? ` REFUSED (${s.result.slice(0, 140)})` : ''}${details ? ` ${JSON.stringify(s.args).slice(0, 300)}` : ''}`).join(' → ') || 'no action'} | ${run.note.replace(/\s+/g, ' ').slice(0, 300)}`);
    }
    console.log(lines.join('\n'));
    await world.app.close();
  }
}
await Promise.all(Array.from({ length: Math.min(AT_ONCE, chosen.length) }, worker));
console.log(`\n${passed} of ${total} checks passed on ${order[0]}. ${Math.round(tokens / 1000)}k tokens, about $${cost.toFixed(3)} at list prices.`);
if (failures.length) { console.log('Not as expected:'); for (const f of failures.sort((a, b) => parseInt(a) - parseInt(b))) console.log(`  ${f}`); process.exitCode = 1; }

// Some accounts keep a connection open for minutes, which would keep this command from ending.
process.exit();
