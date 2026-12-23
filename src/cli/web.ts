// The pages and the bot together, in one program, because only one may use the data at a time.
import { serve } from '@hono/node-server';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { openApp } from '../app.ts';
import { createDashboard } from '../dashboard/index.ts';
import { DATA, loadModels } from './config.ts';

export type WebOptions = { port: number; /** Where it listens. Only this computer, unless someone chooses otherwise. */ host: string; /** Prints a new link for the owner, for a first account or a forgotten password. */ link: boolean };

const ROOT = join(import.meta.dirname, '..', '..');
/** Made anew at every start, in about two seconds, so the pages always fit the server they came with. */
const makePages = () => promisify(execFile)(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], { cwd: join(ROOT, 'web') });

export async function openWeb({ port, host, link }: WebOptions): Promise<void> {
  const { models, order } = await loadModels();
  await makePages();
  const app = openApp({ dataFolder: DATA, models, modelOrder: order });
  const pages = createDashboard(app);
  const address = `http://${host.includes(':') ? `[${host}]` : host}:${port}`;
  const server = serve({ fetch: pages.fetch, port, hostname: host });
  try {
    await new Promise<void>((ready, failed) => { server.once('listening', ready); server.once('error', failed); });
  } catch (error) {
    await app.close();
    throw (error as { code?: string }).code === 'EADDRINUSE' ? new Error(`Something else already uses port ${port}. Choose another, such as: support web --port ${port + 1}`) : error;
  }
  app.engine.start();
  const first = !app.users.owner();
  console.log(`The pages are at ${address}`);
  if (first || link) console.log(`\n${first ? 'Create your account with this link' : 'Set a new password with this link'}. It works once, for 7 days:\n${address}/join/${app.users.invite()}`);
  console.log('\nThe bot is running too. Press Ctrl C to stop both.');

  await new Promise<void>((stop) => { for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop()); });
  console.log('\nStopping…');
  // Open pages hold their connection, so they are told to go first.
  const closing = app.close();
  server.close();
  if ('closeAllConnections' in server) server.closeAllConnections();
  await closing;
}
