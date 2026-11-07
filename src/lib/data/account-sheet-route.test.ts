import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { createAccountSession } from './account-session';
import { accountSheetIdentity } from './account-sheet-route';
import { accountHref } from './account-client';
import { load as localLoad } from '../../routes/character/[id]/+page.server';
import { load as accountLoad } from '../../routes/account/character/[id]/+page.server';

beforeEach(() => clear());
const response = (id: string | null) =>
  Response.json({
    state: id ? 'authenticated' : 'signed-out',
    user: id ? { id, displayName: id } : null,
    allowed: !!id,
  });

it('uses session identity internally and never includes the owner in account URLs', async () => {
  let owner = 'private-owner-A';
  const session = createAccountSession(async () => response(owner));
  const first = await accountSheetIdentity(session);
  expect(first.owner).toBe(owner);
  expect(accountHref('hero')).toBe('/account/character/hero');
  owner = 'private-owner-B';
  const second = await accountSheetIdentity(session);
  expect(second.owner).toBe(owner);
  expect(second.epoch).not.toBe(first.epoch);
});

it('allows the last verified owner offline but refuses a signed-out identity without falling back to local sheets', async () => {
  const online = createAccountSession(async () => response('A'));
  await online.refresh();
  const offline = createAccountSession(async () => {
    throw new Error('offline');
  });
  expect((await accountSheetIdentity(offline)).owner).toBe('A');
  await set('bw-sheet-hero', { name: 'Local copy' });
  const signedOut = createAccountSession(async () => response(null));
  await expect(accountSheetIdentity(signedOut)).rejects.toThrow('Sign in');
  const afterSignOut = createAccountSession(async () => {
    throw new Error('offline');
  });
  await expect(accountSheetIdentity(afterSignOut)).rejects.toThrow('Sign in');
  expect(await get('bw-sheet-hero')).toEqual({ name: 'Local copy' });
});

it('redirects old account URLs without using their owner query and keeps identical local IDs separate', async () => {
  const event = {
    params: { id: 'hero' },
    url: new URL('https://example.test/character/hero?account=someone-else'),
  };
  await expect(localLoad(event as never)).rejects.toMatchObject({
    status: 307,
    location: '/account/character/hero',
  });
  const local = await localLoad({
    ...event,
    url: new URL('https://example.test/character/hero'),
  } as never);
  const account = await accountLoad(event as never);
  expect(local).toMatchObject({ id: 'hero', storage: 'local' });
  expect(account).toMatchObject({ id: 'hero', storage: 'account' });
  expect(account).not.toHaveProperty('owner');
});
