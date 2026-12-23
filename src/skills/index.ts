import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Something the bot knows how to do well, in every project. It sees the description, and reads the rest when it needs it. */
export type Skill = {
  name: string;
  description: string;
  /** 'admin' when it is only for the interfaces where the bot is alone with the admin. */
  where: 'admin' | 'everywhere';
  /** The instructions, and any other pages, by file name. */
  pages: Record<string, string>;
};

/** Each skill is a folder with a SKILL.md, in the common format at agentskills.io. */
export function loadSkills(folder = join(import.meta.dirname, '../../skills')): Skill[] {
  return readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => {
    const pages = Object.fromEntries(readdirSync(join(folder, name)).filter((file) => file.endsWith('.md')).map((file) => [file, readFileSync(join(folder, name, file), 'utf8')]));
    const [, head = '', body = ''] = pages['SKILL.md']?.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
    const value = (key: string) => head.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, 'm'))?.[1]?.trim();
    const description = value('description');
    if (value('name') !== name || !description) throw new Error(`skills/${name}/SKILL.md needs its folder's name and a description.`);
    return { name, description, where: value('where') === 'admin' ? 'admin' : 'everywhere', pages: { ...pages, 'SKILL.md': body.trim() } };
  });
}
