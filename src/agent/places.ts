// Who is where: which chat is whose, where the team hears things, and who may agree to something.
import type { Interface, Interfaces } from '../interfaces/index.ts';
import type { Knowledge } from '../knowledge/index.ts';
import type { Person, ProjectPeople } from '../projects/index.ts';

/** Who may agree to risky learning: the admin, and anyone named in the settings. */
export function mayConfirm(personId: string | undefined, people: ProjectPeople, knowledge: Knowledge): boolean {
  const person = personId === undefined ? undefined : people.get(personId);
  if (!person?.team) return false;
  const named = (knowledge.setting('may_agree') ?? '').split(/,|\band\b/).map((name) => name.trim().toLowerCase());
  return person.admin === true || named.includes(person.name.toLowerCase()) || named.includes(person.id);
}
export const confirmers = (people: ProjectPeople, knowledge: Knowledge) => people.list().filter((p) => mayConfirm(p.id, people, knowledge));
/** The same number can belong to someone else on another app, so both have to match. */
const isWith = (chat: Interface, person: Person) => chat.kind === 'direct' && person.accounts?.some((a) => a.platform === chat.platform && a.address === chat.chat) === true;
/** An interface as people name it: by its name or its short name. */
export const namedChat = <C extends Pick<Interface, 'name' | 'slug'>>(chats: C[], name: string | undefined): C | undefined => { const wanted = name?.trim().toLowerCase(); return chats.find((c) => c.slug === wanted || c.name.toLowerCase() === wanted); };
/** Where the team hears what was learned, if the admin chose a place. */
export const teamPlace = (chats: Interface[], knowledge: Knowledge) => namedChat(chats, knowledge.setting('tell_team'));
/** Of the lines only the admin uses, the one they wrote on last. Before they have written on either, the web. */
export const ownLine = (chats: Interface[], interfaces: Pick<Interfaces, 'history'>) => {
  const lastWord = (chat: Interface) => interfaces.history(chat.project, chat.id, { limit: 30 }).findLast((m) => m.from)?.at ?? '';
  return chats.filter((c) => c.builtIn).reverse().sort((a, b) => lastWord(b).localeCompare(lastWord(a)))[0];
};
/** A person's own registered chat, if they have one. The admin's own lines don't count, because they are seen only when they are opened. */
export const chatWith = (person: Person, chats: Interface[]) => chats.find((c) => !c.builtIn && isWith(c, person));
/** Who a private chat is with. */
export const personIn = (chat: Interface, people: Pick<ProjectPeople, 'list'>) => people.list().find((p) => isWith(chat, p));
