import 'fake-indexeddb/auto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { clear, entries, get as read, set } from 'idb-keyval';
import { get, writable } from 'svelte/store';
import {
  companionAbilities,
  listCompanionOptions,
  listLinkedCharacters,
  saveCompanionLink,
} from './companion-links';
import { sheetDatabase } from './storage-transaction';
import { newCharacter, createAccountCharacters } from './account-creation';
import { accountKey, portableCharacter, createAccountSheet } from './account-persistence';
import { buildBundle } from './sheet-format/codec';
import type { AccountSession } from './account-session';
import type { Character } from '$lib/types';
import type { AsyncWritable } from './async-load-store';
import { DEMON_ABILITY_ID } from './companion-types';

vi.mock('./sheet-recovery', async (original) => ({
  ...(await original<object>()),
  ensureSheetMigration: async () => {},
}));
beforeEach(() => clear(sheetDatabase));
afterEach(() => vi.unstubAllGlobals());
function setup() {
  const identity = writable({ owner: 'A', epoch: 1 });
  const current = () => {
    const value = get(identity);
    return {
      epoch: value.epoch,
      account: {
        user: { id: value.owner, displayName: value.owner },
        allowed: true,
        state: 'authenticated',
      },
    } as ReturnType<AccountSession['current']>;
  };
  const session: AccountSession = {
    current,
    refresh: async () => {},
    subscribe: (run) => identity.subscribe(() => run(current())),
  };
  const root = newCharacter(
    {
      name: 'Hero',
      abilities: [
        {
          id: 'bond',
          name: 'Old companion',
          type: 'companion',
          companionSheetId: 'old',
          desc: 'My custom bond.',
        },
      ],
    },
    'hero',
  );
  const target = newCharacter(
    { name: 'Pip', calling: { id: 'calling-animal', name: 'Companion' } },
    'pip',
  );
  const store = writable(root);
  const sheet: AsyncWritable<Character> = {
    subscribe: store.subscribe,
    loaded: Promise.resolve(),
    async set(value) {
      await set('bw-sheet-hero', value, sheetDatabase);
      store.set(value);
    },
    async update(fn) {
      await this.set(fn(get(store)));
    },
  };
  return {
    session,
    root,
    target,
    sheet,
    store,
    switchAccount: () => identity.set({ owner: 'B', epoch: 2 }),
  };
}

it('lists only valid local sheets, excluding the owner sheet and account/cache records', async () => {
  const api = setup();
  await set('bw-sheet-hero', api.root, sheetDatabase);
  await set('bw-sheet-pip', api.target, sheetDatabase);
  await set('bw-sheet-bad', { id: 'mismatch' }, sheetDatabase);
  await set(
    'bw-sheet-grim',
    newCharacter(
      { name: 'Grimblade', calling: { id: 'calling-grimblade', name: 'Companion' } },
      'grim',
    ),
    sheetDatabase,
  );
  await set(
    'bw-sheet-sorcerer',
    newCharacter(
      { name: 'Sorcerer', calling: { id: 'calling-demonic-sorcerer', name: 'Demonic Sorcerer' } },
      'sorcerer',
    ),
    sheetDatabase,
  );
  await set(accountKey('A', 'account'), { character: api.target }, sheetDatabase);
  expect(await listCompanionOptions('hero', null, api.session)).toEqual([
    { id: 'pip', name: 'Pip', calling: 'Companion', callingId: 'calling-animal' },
  ]);
});

it('replaces the structured link, archives the prior owner sheet and preserves the old companion', async () => {
  const api = setup();
  await set('bw-sheet-pip', api.target, sheetDatabase);
  const old = newCharacter({ name: 'Old friend' }, 'old');
  await set('bw-sheet-old', old, sheetDatabase);
  await saveCompanionLink(api.sheet, 'hero', null, api.session, {
    abilityId: 'bond',
    targetId: 'pip',
  });
  expect(get(api.sheet).abilities[0]).toMatchObject({
    id: 'bond',
    companionSheetId: 'pip',
    name: 'Pip',
    desc: 'My custom bond.',
  });
  expect(await listLinkedCharacters('pip', null, api.session)).toEqual([
    { id: 'hero', name: 'Hero', href: '/character/hero' },
  ]);
  expect(await listLinkedCharacters('old', null, api.session)).toEqual([]);
  expect(await read('bw-sheet-old', sheetDatabase)).toEqual(structuredClone(old));
  const archives = (await entries<string, any>(sheetDatabase)).filter(([key]) =>
    key.startsWith('bw-recovery:companion:'),
  );
  expect(archives).toHaveLength(1);
  expect(archives[0][1].character.abilities[0].companionSheetId).toBe('old');
  const { bundle } = await buildBundle(
    new Map([
      ['hero', get(api.sheet)],
      ['pip', api.target],
    ]),
    ['hero'],
    null,
  );
  expect(bundle.unresolvedRelations).toEqual([]);
  expect(bundle.sheets[0].relations).toEqual([
    { kind: 'companion', abilityId: 'bond', sheetId: 'pip' },
  ]);
});

it('finds multiple incoming links without storing inverse relations on the companion', async () => {
  const api = setup();
  await set('bw-sheet-pip', api.target, sheetDatabase);
  for (const id of ['one', 'two']) {
    await set(
      `bw-sheet-${id}`,
      newCharacter(
        {
          name: id,
          abilities: [{ id: 'bond', name: 'Pip', type: 'companion', companionSheetId: 'pip' }],
        },
        id,
      ),
      sheetDatabase,
    );
  }
  expect((await listLinkedCharacters('pip', null, api.session)).map((row) => row.id)).toEqual([
    'one',
    'two',
  ]);
  expect((await read('bw-sheet-pip', sheetDatabase)).abilities).toEqual(api.target.abilities);
});

it('finds incoming account links using only the current owner’s documents and ownerless URLs', async () => {
  const api = setup();
  const parent = newCharacter(
    {
      name: 'Account parent',
      abilities: [{ id: 'bond', name: 'Pip', type: 'companion', companionSheetId: 'pip' }],
    },
    'parent',
  );
  await createAccountCharacters('A', parent, [api.target], api.session);
  await set('bw-sheet-local', { ...parent, id: 'local' }, sheetDatabase);
  await set(
    accountKey('B', 'foreign'),
    {
      format: 'bw-account-cache',
      version: 1,
      owner: 'B',
      id: 'foreign',
      token: 'x',
      character: { ...parent, id: 'foreign' },
      revision: 0,
      savedRevision: -1,
    },
    sheetDatabase,
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ characters: [], nextCursor: null })),
  );
  expect(await listLinkedCharacters('pip', 'A', api.session)).toEqual([
    { id: 'parent', name: 'Account parent', href: '/account/character/parent' },
  ]);
  api.switchAccount();
  await expect(listLinkedCharacters('pip', 'A', api.session)).rejects.toThrow('account changed');
});

it('adds a new link or removes one without changing the target sheet or custom text', async () => {
  const api = setup();
  const added = companionAbilities([], {
    id: 'pip',
    name: 'Pip',
    calling: 'Companion',
    callingId: 'calling-animal',
  });
  expect(added[0].companionSheetId).toBe('pip');
  await saveCompanionLink(api.sheet, 'hero', null, api.session, {
    abilityId: 'bond',
    targetId: null,
  });
  expect(get(api.sheet).abilities[0]).not.toHaveProperty('companionSheetId');
  expect(get(api.sheet).abilities[0].desc).toBe('My custom bond.');
});

it('clears generated deferred reminders when linking but preserves Perk entitlement in recovery', () => {
  const reminder = {
    id: 'bond',
    name: 'Your Companion',
    type: 'companion' as const,
    desc: 'This companion has not been created yet. Create it separately using 5 Companion Perks (2 additional Perks).',
  };
  const changed = companionAbilities(
    [reminder],
    { id: 'pip', name: 'Pip', calling: 'Companion', callingId: 'calling-animal' },
    'bond',
  );
  expect(changed[0].desc).toBe('Your bonded companion.');
  expect(reminder.desc).toContain('5 Companion Perks');
});

it('rejects self-links and deleted targets before changing the owner sheet', async () => {
  const api = setup();
  await expect(
    saveCompanionLink(api.sheet, 'hero', null, api.session, {
      abilityId: 'bond',
      targetId: 'hero',
    }),
  ).rejects.toThrow('own companion');
  await expect(
    saveCompanionLink(api.sheet, 'hero', null, api.session, {
      abilityId: 'bond',
      targetId: 'missing',
    }),
  ).rejects.toThrow('unavailable');
  expect(get(api.sheet)).toEqual(api.root);
  expect(await entries(sheetDatabase)).toEqual([]);
});

it('rejects an ordinary character target even when its Calling is renamed Companion', async () => {
  const api = setup();
  await set(
    'bw-sheet-grim',
    newCharacter({ calling: { id: 'calling-grimblade', name: 'Companion' } }, 'grim'),
    sheetDatabase,
  );
  await expect(
    saveCompanionLink(api.sheet, 'hero', null, api.session, {
      abilityId: 'bond',
      targetId: 'grim',
    }),
  ).rejects.toThrow('animal companion or familiar');
  expect(get(api.sheet)).toEqual(api.root);
});

it('keeps the incorporeal Demon as a named ability and permits only removal of an old erroneous link', () => {
  const demon = {
    id: DEMON_ABILITY_ID,
    name: 'My demon',
    type: 'companion' as const,
    companionSheetId: 'old',
  };
  expect(() =>
    companionAbilities(
      [demon],
      { id: 'pip', name: 'Pip', calling: 'Companion', callingId: 'calling-animal' },
      demon.id,
    ),
  ).toThrow('does not use');
  const detached = companionAbilities([demon], null, demon.id);
  expect(detached[0].name).toBe('My demon');
  expect(detached[0]).not.toHaveProperty('companionSheetId');
  expect(demon.companionSheetId).toBe('old');
});

it('isolates account candidate lists by owner and follows pagination with expected-owner requests', async () => {
  const api = setup();
  await createAccountCharacters('A', api.target, [], api.session);
  const other = { ...api.target, id: 'foreign', name: 'Foreign' };
  await set(
    accountKey('B', 'foreign'),
    {
      format: 'bw-account-cache',
      version: 1,
      owner: 'B',
      id: 'foreign',
      token: 'x',
      character: other,
      revision: 0,
      savedRevision: -1,
    },
    sheetDatabase,
  );
  let calls = 0;
  const nativeCompanion = await portableCharacter(api.target);
  const nativeAdventurer = await portableCharacter(
    newCharacter(
      { name: 'Other adventurer', calling: { id: 'calling-grimblade', name: 'Companion' } },
      'ordinary',
    ),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      expect(init.headers['X-Brighter-Worlds-Owner']).toBe('A');
      if (String(url).includes('/api/characters?')) {
        calls++;
        return Response.json({
          characters:
            calls === 1
              ? [
                  { docId: 'remote1', meta: { name: 'Remote 1' } },
                  { docId: 'ordinary', meta: { calling: 'Companion' } },
                ]
              : [{ docId: 'remote2', meta: { name: 'Remote 2' } }],
          nextCursor: calls === 1 ? { docId: 'remote1', updatedAt: 1 } : null,
        });
      }
      const docId = String(url).split('/').at(-1)!;
      const data = docId === 'ordinary' ? nativeAdventurer : { ...nativeCompanion, id: docId };
      return Response.json({ sheet: { docId, data, version: 1, createdAt: 1, updatedAt: 1 } });
    }),
  );
  const options = await listCompanionOptions('hero', 'A', api.session);
  expect(options.map((option) => option.id).sort()).toEqual(['pip', 'remote1', 'remote2']);
  expect(calls).toBe(2);
});

it('refuses a late candidate response after account switching', async () => {
  const api = setup();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      api.switchAccount();
      return Response.json({ characters: [], nextCursor: null });
    }),
  );
  await expect(listCompanionOptions('hero', 'A', api.session)).rejects.toThrow('account changed');
});

it('refuses a selected account target when authorization changes during its load', async () => {
  const api = setup();
  const document = await portableCharacter(api.target);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      api.switchAccount();
      return Response.json({
        sheet: { docId: 'pip', data: document, version: 1, createdAt: 1, updatedAt: 1 },
      });
    }),
  );
  await expect(
    saveCompanionLink(api.sheet, 'hero', 'A', api.session, { abilityId: 'bond', targetId: 'pip' }),
  ).rejects.toThrow('account changed');
  expect(get(api.sheet)).toEqual(api.root);
  expect(await entries(sheetDatabase)).toEqual([]);
});

it('saves an account companion relation through the owner-scoped versioned draft queue', async () => {
  const api = setup();
  let remoteRoot = await portableCharacter(api.root);
  const remoteTarget = await portableCharacter(api.target);
  let updates = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init: RequestInit = {}) => {
      expect((init.headers as Record<string, string>)['X-Brighter-Worlds-Owner']).toBe('A');
      if (init.method === 'PUT') {
        const body = JSON.parse(init.body as string);
        expect(body.version).toBe(1);
        expect(body.sheet.relations).toEqual([
          { kind: 'companion', abilityId: 'bond', sheetId: 'pip' },
        ]);
        remoteRoot = body.sheet;
        updates++;
        return Response.json({ version: 2, updatedAt: 2 });
      }
      const document = String(url).endsWith('/pip') ? remoteTarget : remoteRoot;
      return Response.json({
        sheet: { docId: document.id, data: document, version: 1, createdAt: 1, updatedAt: 1 },
      });
    }),
  );
  const online = createAccountSheet('A', 'hero', api.session, {
    autoSave: false,
    database: sheetDatabase,
  });
  try {
    await online.loaded;
    await saveCompanionLink(online.sheet, 'hero', 'A', api.session, {
      abilityId: 'bond',
      targetId: 'pip',
    });
    const row = await read(accountKey('A', 'hero'), sheetDatabase);
    expect(row.character.abilities[0].companionSheetId).toBe('pip');
    expect(updates).toBe(0);
    const archives = (await entries<string, any>(sheetDatabase)).filter(([key]) =>
      key.startsWith('bw-recovery:account:'),
    );
    expect(
      archives.some(
        ([, row]) => row.owner === 'A' && row.character?.abilities[0].companionSheetId === 'old',
      ),
    ).toBe(true);
    await online.flush();
    expect(updates).toBe(1);
  } finally {
    online.dispose();
  }
});

it('keeps the previous link if recovery cannot be written', async () => {
  const api = setup();
  await expect(
    saveCompanionLink(
      api.sheet,
      'hero',
      null,
      api.session,
      { abilityId: 'bond', targetId: null },
      () => Promise.reject(new Error('Disk full')),
    ),
  ).rejects.toThrow('Disk full');
  expect(get(api.sheet)).toEqual(api.root);
});

it('keeps concurrent owner ability edits when a selected target finishes loading', async () => {
  const api = setup();
  const document = await portableCharacter(api.target);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      api.store.update((character) => ({
        ...character,
        abilities: character.abilities.map((ability) => ({
          ...ability,
          desc: 'Edited while loading.',
        })),
      }));
      return Response.json({
        sheet: { docId: 'pip', data: document, version: 1, createdAt: 1, updatedAt: 1 },
      });
    }),
  );
  await expect(
    saveCompanionLink(api.sheet, 'hero', 'A', api.session, { abilityId: 'bond', targetId: 'pip' }),
  ).rejects.toThrow('entry changed');
  expect(get(api.sheet).abilities[0].desc).toBe('Edited while loading.');
  expect(get(api.sheet).abilities[0].companionSheetId).toBe('old');
});
