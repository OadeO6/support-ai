/** Someone who can sign in to the dashboard. */
export type User = { id: string; name: string; email: string; about: string };

export type ProjectState = 'draft' | 'published' | 'paused' | 'archived';
export type Project = {
  id: string;
  name: string;
  /** The name the bot goes by in this project's chats. */
  botName: string;
  state: ProjectState;
  /** The interface that is told when something is wrong with the bot itself. */
  alertsTo: string | null;
  createdAt: string;
};

/** How a chat app identifies someone, such as { platform: 'whatsapp', address: '2348012345678' }. */
export type Account = { platform: string; address: string };

export type Person = {
  id: string;
  name: string;
  /** Only team members can assign, resolve, close, clear an approval tag or teach. */
  team: boolean;
  /** One per project. Always part of the team. */
  admin?: boolean;
  /** What they do, in plain words. */
  about?: string;
  /** The dashboard user they are linked to. */
  userId?: string | null;
  accounts?: Account[];
};

export interface People {
  get(id: string): Person | undefined;
  list(): Person[];
}

/** One project's people. Linking an account only lets the bot recognise someone; it never allows messaging them. */
export interface ProjectPeople extends People {
  byAccount(account: Account): Person | undefined;
  byUser(userId: string): Person | undefined;
  add(person: { name: string; about?: string; team?: boolean; userId?: string | null; accounts?: Account[] }): Person;
  update(id: string, patch: { name?: string; about?: string; team?: boolean; userId?: string | null }): Person;
  link(id: string, account: Account): Person;
  unlink(id: string, account: Account): Person;
}

export interface Users {
  signUp(user: { name: string; email: string; password: string; about?: string }): Promise<User>;
  /** Returns undefined when the email or password is wrong, without saying which. */
  signIn(email: string, password: string): Promise<{ user: User; token: string } | undefined>;
  bySession(token: string): User | undefined;
  signOut(token: string): void;
  get(id: string): User | undefined;
}

export interface Projects {
  /** The creator becomes the project's admin and its first person. Without an `id`, they can be linked to a dashboard user later. */
  create(project: { name: string; botName: string }, creator: { id?: string; name: string; about: string }): Project;
  get(id: string): Project | undefined;
  list(): Project[];
  /** Projects this user is linked to as a person. */
  listFor(userId: string): (Project & { me: Person })[];
  update(id: string, patch: { name?: string; botName?: string; alertsTo?: string | null }): Project;
  /** Publishing needs at least one registered interface. */
  setState(id: string, state: ProjectState): Project;
  people(projectId: string): ProjectPeople;
}
