export type Person = {
  id: string;
  name: string;
  /** Only team members can assign, resolve, close, clear an approval tag or teach. */
  team: boolean;
  /** What they do, in plain words. */
  about?: string;
};

export interface People {
  get(id: string): Person | undefined;
  list(): Person[];
}
