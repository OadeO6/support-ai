import { createCn } from 'cn/config';

/** Joins class names, where a later one wins over an earlier one of its kind. It has to know our own text sizes, or it takes them for colours. */
export const cn = createCn({ extend: { classGroups: { 'font-size': [{ text: ['meta', 'body', 'document', 'title', 'display'] }], shadow: [{ shadow: ['menu'] }] } } });
