/** 'p12' to 12. Anything else to -1, which matches nothing. */
export const idOf = (prefix: string, id: string) => (new RegExp(`^${prefix}[1-9]\\d*$`).test(id) ? Number(id.slice(prefix.length)) : -1);
/** Whether a change failed because it would repeat something that must be unique. */
export const unique = (error: unknown) => (error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT') === true;
