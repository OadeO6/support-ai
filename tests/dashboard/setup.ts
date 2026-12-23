import { createDashboard } from '../../src/dashboard/index.ts';
import { setup } from '../agent/setup.ts';

/** The camp with its pages, and a browser for each person that keeps its own cookie. */
export async function withPages() {
  const t = await setup();
  const server = createDashboard(t.app);
  const browser = (cookie = '') => {
    const send = async (method: string, path: string, data?: unknown, headers: Record<string, string> = {}) => {
      const form = data instanceof FormData;
      const response = await server.request(`http://pages.test/api${path}`, {
        method, headers: { host: 'pages.test', 'sec-fetch-site': 'same-origin', ...(cookie && { cookie }), ...(data !== undefined && !form && { 'content-type': 'application/json' }), ...headers },
        ...(data !== undefined && { body: form ? data : JSON.stringify(data) }),
      });
      const set = response.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      return response;
    };
    const json = async (method: string, path: string, data?: unknown) => { const response = await send(method, path, data); return { status: response.status, body: await response.json() as any }; };
    return { send, get: (path: string) => json('GET', path), post: (path: string, data: unknown = {}) => json('POST', path, data), patch: (path: string, data: unknown) => json('PATCH', path, data), cookie: () => cookie };
  };
  const admin = browser();
  await admin.post('/sign-in', { email: 'admin@example.com', password: 'a long password' });
  /** Someone on the team, with an account of their own. */
  const member = async (person: string, email: string) => { const b = browser(); await b.post(`/links/${t.app.users.invite(person)}`, { name: 'Someone', email, password: 'another password' }); return b; };
  return { ...t, server, browser, admin, member, base: `/projects/${t.project}`, word: t.admin };
}
