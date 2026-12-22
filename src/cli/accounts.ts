// Shows which AI models the bot uses, in order.
//   ./support accounts                                  show them
//   ./support accounts openai/gpt-6-luna minimax/...    use exactly these, in this order
//   ./support accounts --sign-out openai                forget a login
import { allModels, readOrder, saveOrder, splitName } from './config.ts';

const args = process.argv.slice(2);
const models = allModels();
if (args[0] === '--sign-out' && args[1]) {
  await models.logout(args[1]);
  saveOrder(readOrder().filter((name) => splitName(name).provider !== args[1]));
  console.log(`Signed out of ${args[1]}.`);
} else if (args.length > 0) {
  const unknown = args.filter((name) => !models.getModel(splitName(name).provider, splitName(name).id));
  if (unknown.length) { console.error(`Unknown: ${unknown.join(', ')}. Use provider/model.`); process.exit(1); }
  saveOrder(args);
}
const order = readOrder();
const ready = new Set((await models.getAvailable()).map((m) => m.provider));
console.log(order.length ? 'The bot tries these in order:' : 'No AI account is set up yet. Run ./support login');
for (const [i, name] of order.entries()) console.log(`  ${i + 1}. ${name}${ready.has(splitName(name).provider) ? '' : '   (not signed in)'}`);
