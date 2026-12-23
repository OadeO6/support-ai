// What an open page hears while it is open: only that something changed. The page then asks for it, so nothing is said here that it may not see.
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { App } from '../app.ts';
import type { Session } from './entry.ts';
import type { InProject } from './http.ts';

export function changeRoutes(app: App, sessions: Session) {
  return new Hono<InProject>().get('/changes', (c) => streamSSE(c, async (stream) => {
    const { project, me, user } = c.var;
    const news = new Map<'issues' | 'assistant', Set<number>>();
    let wake = () => {};
    const tell = (what: 'issues' | 'assistant', issue?: number) => { const list = news.get(what) ?? new Set(); if (issue !== undefined) list.add(issue); news.set(what, list); wake(); };
    const stops = [app.board(project.id).on(({ issue }) => tell('issues', issue.number))];
    // The conversation belongs to the admin alone.
    if (me.admin) {
      const mine = (chat: { project: string; adapter: string }) => chat.project === project.id && chat.adapter === 'web';
      stops.push(app.web.watch(project.id, () => tell('assistant')), app.engine.onWork((chat) => { if (mine(chat)) tell('assistant'); }), app.interfaces.on((event) => { if (mine(event.interface)) tell('assistant'); }));
    }
    let gone = false;
    const end = () => { gone = true; app.closing.removeEventListener('abort', end); for (const stop of stops) stop(); wake(); };
    stream.onAbort(end);
    app.closing.addEventListener('abort', end);
    await stream.writeSSE({ event: 'hello', data: '' });
    while (!gone) {
      // Someone who was taken off the team or signed out elsewhere stops hearing of it, and the page then finds out why.
      if (sessions.read(c)?.id !== user.id || !app.projects.people(project.id).byUser(user.id)?.team) { end(); break; }
      const now = [...news]; news.clear();
      for (const [event, issues] of now) await stream.writeSSE({ event, data: JSON.stringify([...issues]) });
      if (now.length) continue;
      await new Promise<void>((done) => { const timer = setTimeout(() => { void stream.writeSSE({ event: 'still', data: '' }); done(); }, 25_000); wake = () => { clearTimeout(timer); done(); }; });
    }
  }));
}
