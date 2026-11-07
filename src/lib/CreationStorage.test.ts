import { render } from 'svelte/server';
import { get, writable } from 'svelte/store';
import { expect, it, vi } from 'vitest';
import type { Account, AccountSession } from './data/account-session';
import CreationStorage from './CreationStorage.svelte';

const fixture = vi.hoisted(() => ({ session: undefined as unknown as AccountSession }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://bwo.localhost/character/new') } }));
vi.mock('$lib/data/account-session', () => ({ getAccountSession: () => fixture.session }));
function session(account: Account | null) {
  const state = writable({ account, epoch: 1 });
  fixture.session = {
    subscribe: state.subscribe,
    current: () => get(state),
    refresh: async () => {},
  };
}
it('renders Account selected by default for an eligible signed-in user', () => {
  session({ allowed: true, user: { id: 'A' } } as Account);
  const result = render(CreationStorage);
  expect(result.body).toContain('role="switch"');
  expect(result.body).toContain('aria-checked="true"');
  expect(result.body).not.toContain('type="radio"');
  expect(result.body).toContain('This browser');
});
it('renders the explicit browser choice and the signed-out sign-in prompt', () => {
  session({ allowed: true, user: { id: 'A' } } as Account);
  expect(render(CreationStorage, { props: { value: 'local' } }).body).toContain(
    'aria-checked="false"',
  );
  session(null);
  const result = render(CreationStorage);
  expect(result.body).toContain('This character will be stored in this browser.');
  expect(result.body).toContain('Sign in to a ttrpg.tools account');
  expect(result.body).not.toContain('type="radio"');
});
