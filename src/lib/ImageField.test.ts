import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';
import { readable } from 'svelte/store';
import type { AccountSession } from './data/account-session';
import ImageField from './ImageField.svelte';

const context = vi.hoisted(() => ({ session: undefined as unknown as AccountSession }));
vi.mock('./data/account-session', async (original) => ({
  ...(await original<object>()),
  getAccountSession: () => context.session,
}));
function session(signedIn: boolean) {
  const state = {
    epoch: 1,
    account: {
      state: signedIn ? 'authenticated' : 'signed-out',
      user: signedIn ? { id: 'A', displayName: 'A' } : null,
      allowed: signedIn,
      storageConfigured: true,
    },
  } as ReturnType<AccountSession['current']>;
  context.session = {
    subscribe: readable(state).subscribe,
    current: () => state,
    refresh: async () => {},
  };
}
it('offers one accessible full-width choose/drop target for an eligible signed-in owner', () => {
  session(true);
  const { body } = render(ImageField, { props: { value: undefined, owner: 'A' } });
  expect(body).toContain('Choose image');
  expect(body).toContain('or drop here');
  expect(body).toContain('publicly accessible by URL');
  expect(body).not.toContain('Saved image');
});
it('retains manual URL editing without a drop/upload target when signed out or in another account', () => {
  session(false);
  const signedOut = render(ImageField, { props: { value: '' } }).body;
  expect(signedOut).toContain('Image URL (optional)');
  expect(signedOut).not.toContain('or drop here');
  session(true);
  expect(render(ImageField, { props: { value: '', owner: 'B' } }).body).not.toContain(
    'or drop here',
  );
});
