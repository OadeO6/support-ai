import { readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

/** The kinds of file the bot can read. */
export const TYPES: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain', '.md': 'text/plain', '.csv': 'text/csv' };
export const home = (path: string) => path.replace(/^~(?=\/|$)/, process.env.HOME ?? '~');

/** Folders and readable files that continue what was typed. Names with spaces are quoted. */
export function filesFor(typed: string, folder: string): { value: string; label: string }[] {
  const plain = typed.replace(/^["']/, '');
  const cut = plain.lastIndexOf('/') + 1;
  const inside = plain.slice(0, cut), start = plain.slice(cut);
  const where = home(inside).startsWith('/') ? home(inside) : join(folder, inside);
  const isFolder = (name: string) => { try { return statSync(join(where, name)).isDirectory(); } catch { return false; } };
  let names: string[];
  try { names = readdirSync(where); } catch { return []; }
  return names
    .filter((name) => name.toLowerCase().startsWith(start.toLowerCase()) && (start.startsWith('.') || !name.startsWith('.')))
    .map((name) => ({ name, folder: isFolder(name) }))
    .filter((f) => f.folder || TYPES[extname(f.name).toLowerCase()])
    .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name))
    .slice(0, 50)
    .map((f) => {
      const path = `${inside}${f.name}${f.folder ? '/' : ''}`;
      // A folder's quote stays open, so typing can go on inside it.
      return { value: /\s/.test(path) ? `"${path}${f.folder ? '' : '"'}` : path, label: `${f.name}${f.folder ? '/' : ''}` };
    });
}
