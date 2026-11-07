import { expect, it } from 'vitest';
import { callingManager } from './calling-manager';
import { characterNames, suggestCharacterName } from './character-names';
import {
  creationStorageMode,
  isEmbeddedCreation,
  resolveCreationStorage,
} from './creation-options';
import type { Account, AccountSession } from './account-session';

it('provides twelve distinct editable suggestions for every Calling and companion template', () => {
  for (const calling of [...callingManager.getAll(), ...callingManager.getHidden()]) {
    const names = characterNames[calling.id];
    expect(names, calling.id).toHaveLength(12);
    expect(new Set(names).size).toBe(12);
    expect(names.every((name) => name.trim().length > 0)).toBe(true);
    expect(suggestCharacterName(calling.id, '', () => 0)).toBe(names[0]);
    expect(suggestCharacterName(calling.id, names[0], () => 0)).toBe(names[1]);
  }
  expect(suggestCharacterName('custom-calling')).toBeTruthy();
});

it('defaults signed-in eligible users to account storage while preserving explicit browser choice', () => {
  const account = { user: { id: 'A' }, allowed: true } as Account;
  expect(creationStorageMode('auto', new URLSearchParams(), account)).toBe('account');
  expect(creationStorageMode('auto', new URLSearchParams('storage=local'), account)).toBe('local');
  expect(creationStorageMode('local', new URLSearchParams('storage=account'), account)).toBe(
    'local',
  );
  expect(creationStorageMode('account', new URLSearchParams(), null)).toBe('account');
  expect(creationStorageMode('auto', new URLSearchParams(), null)).toBe('local');
  expect(creationStorageMode('auto', new URLSearchParams(), { ...account, allowed: false })).toBe(
    'local',
  );
});

it('recognizes embedded presentation without treating arbitrary query text as authorization', () => {
  expect(isEmbeddedCreation(new URLSearchParams('embed=parallax'))).toBe(true);
  expect(isEmbeddedCreation(new URLSearchParams('embed=foundry'))).toBe(true);
  expect(isEmbeddedCreation(new URLSearchParams('embed=frame'))).toBe(true);
  expect(isEmbeddedCreation(new URLSearchParams(), true)).toBe(true);
  expect(isEmbeddedCreation(new URLSearchParams('embed=false'))).toBe(false);
  expect(isEmbeddedCreation(new URLSearchParams())).toBe(false);
});

it('resolves first-load identity before choosing storage and never waits for auth for explicit local creation', async () => {
  let account: Account | null = null;
  let refreshes = 0;
  const session = {
    current: () => ({ account }),
    refresh: async () => {
      refreshes++;
      account = { user: { id: 'A' }, allowed: true } as Account;
    },
  } as AccountSession;
  expect(await resolveCreationStorage('local', new URLSearchParams(), session)).toEqual({
    storage: 'local',
    owner: '',
  });
  expect(refreshes).toBe(0);
  expect(await resolveCreationStorage('auto', new URLSearchParams(), session)).toEqual({
    storage: 'account',
    owner: 'A',
  });
  expect(refreshes).toBe(1);
});

it('keeps account intent on outages and rejects an identity change before creating anything', async () => {
  const account = { user: { id: 'A' }, allowed: true } as Account;
  let current: Account | null = account;
  const session = {
    current: () => ({ account: current }),
    refresh: async () => {
      current = null;
    },
  } as AccountSession;
  await expect(resolveCreationStorage('auto', new URLSearchParams(), session)).rejects.toThrow(
    'Sign in',
  );
  current = account;
  session.refresh = async () => {
    current = { ...account, user: { ...account.user!, id: 'B' } };
  };
  await expect(resolveCreationStorage('auto', new URLSearchParams(), session)).rejects.toThrow(
    'account changed',
  );
});
