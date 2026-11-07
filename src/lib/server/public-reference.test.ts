import { expect, it, vi } from 'vitest';
vi.mock('$app/environment', () => ({ building: false }));
import { handle } from '../../hooks.server';
import { event, authService } from './test-fixtures';
import { load } from '../../routes/arcana/+page.server';

it.each(['/arcana', '/arcana/'])(
  'serves %s during development prerendering without reading session state',
  async (path) => {
    const auth = authService();
    const ev = event(path, { auth, token: 'existing-session' });
    Object.defineProperty(ev.url, 'searchParams', {
      get() {
        throw new Error('Cannot access url.searchParams on a page with prerendering enabled');
      },
    });
    ev.cookies.get = () => {
      throw new Error('Reference content cannot depend on cookies');
    };
    const resolve = vi.fn(async () => {
      const data = await load(ev as never);
      expect(data).toMatchObject({ spells: expect.any(Array), rituals: expect.any(Array) });
      expect(data!.spells.length).toBeGreaterThan(0);
      expect(data!.rituals.length).toBeGreaterThan(0);
      return new Response('Arcana spells and rituals');
    });
    const response = await handle({ event: ev, resolve } as Parameters<typeof handle>[0]);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Arcana spells and rituals');
    expect(auth.getSessionCookieName).not.toHaveBeenCalled();
    expect(auth.verifySession).not.toHaveBeenCalled();
    expect(auth.redeemLoginCompletion).not.toHaveBeenCalled();
  },
);
