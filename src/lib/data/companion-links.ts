import { entries, get as read, type UseStore } from 'idb-keyval';
import { get } from 'svelte/store';
import { isEmpty, type Ability, type Character } from '$lib/types';
import type { AsyncWritable } from './async-load-store';
import { normalizeLegacySheet } from './legacy-sheet';
import { ensureSheetMigration } from './sheet-recovery';
import { snapshotState } from '$lib/util/snapshot.svelte';
import { canonical } from './sheet-format/codec';
import { accountClient, accountHref, AccountError } from './account-client';
import { isCompanionCalling, isSheetCompanionAbility } from './companion-types';
import { cachedAccount, cacheAccountGraph } from './account-persistence';
import { canReadAccount, canSaveAccount, type AccountSession } from './account-session';
import { transaction, sheetDatabase } from './storage-transaction';

export interface CompanionOption {
  id: string;
  name: string;
  calling: string;
  callingId: string;
}
function checkAccess(owner: string | null | undefined, session: AccountSession, epoch: number) {
  if (owner && (!canReadAccount(session, owner) || session.current().epoch !== epoch))
    throw new Error('The account changed. Reopen the companion picker.');
}
interface LinkedSheet extends CompanionOption {
  companionIds: string[];
}
const summary = (character: Character): LinkedSheet => ({
  ...option(character),
  companionIds: character.abilities
    .filter(isSheetCompanionAbility)
    .flatMap((ability) => (ability.companionSheetId ? [ability.companionSheetId] : [])),
});
const option = (character: Character): CompanionOption => ({
  id: character.id,
  name: character.name,
  calling: character.calling.name,
  callingId: character.calling.id,
});
function usableLocal(value: unknown, id: string) {
  if (!value || isEmpty(value)) throw new Error('This character is unavailable.');
  return normalizeLegacySheet(value, id);
}

async function listScopedSheets(
  rootId: string,
  owner: string | null | undefined,
  session: AccountSession,
  database: UseStore = sheetDatabase,
) {
  const epoch = session.current().epoch;
  const options = new Map<string, LinkedSheet>();
  if (owner) {
    checkAccess(owner, session, epoch);
    const cached = await cachedAccount(owner, database);
    checkAccess(owner, session, epoch);
    if (canSaveAccount(session, owner)) {
      const client = accountClient(owner);
      let cursor: Awaited<ReturnType<typeof client.list>>['nextCursor'] = null;
      const seen = new Set<string>();
      for (let page = 0; page < 20; page++) {
        const result = await client.list(cursor);
        checkAccess(owner, session, epoch);
        // List metadata has display labels, not a reliable native Calling identity.
        // Read uncached documents in bounded batches rather than guessing by name.
        const uncached = result.characters.filter(
          (item) => item.docId !== rootId && !cached.some((row) => row.id === item.docId),
        );
        for (let offset = 0; offset < uncached.length; offset += 4) {
          const documents = await Promise.all(
            uncached.slice(offset, offset + 4).map(async (item) => {
              try {
                return await client.get(item.docId);
              } catch (error) {
                if (error instanceof AccountError && error.code === 'not_found') return undefined;
                throw error;
              }
            }),
          );
          checkAccess(owner, session, epoch);
          for (const document of documents) {
            if (document) {
              options.set(document.docId, {
                id: document.docId,
                name: document.data.character.name,
                calling: document.data.character.calling.name,
                callingId: document.data.character.calling.id,
                companionIds: document.data.relations
                  .filter((relation) => {
                    const ability = document.data.character.abilities.find(
                      (ability) => ability.id === relation.abilityId,
                    );
                    return ability && isSheetCompanionAbility(ability);
                  })
                  .map((relation) => relation.sheetId),
              });
            }
          }
        }
        cursor = result.nextCursor;
        if (!cursor) break;
        const key = JSON.stringify(cursor);
        if (seen.has(key) || page === 19)
          throw new Error('The character list is too large to load completely. Try again.');
        seen.add(key);
      }
    }
    for (const row of cached) {
      if (row.deleted || row.error?.code === 'not_found') options.delete(row.id);
      else options.set(row.id, summary(row.character));
    }
  } else {
    await ensureSheetMigration();
    for (const [key, value] of await entries<string, unknown>(database)) {
      if (typeof key !== 'string' || !key.startsWith('bw-sheet-') || key === 'bw-sheet-list')
        continue;
      try {
        const character = usableLocal(value, key.slice('bw-sheet-'.length));
        options.set(character.id, summary(character));
      } catch {
        /* Invalid records remain available through storage recovery. */
      }
    }
  }
  options.delete(rootId);
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function listCompanionOptions(
  rootId: string,
  owner: string | null | undefined,
  session: AccountSession,
  database: UseStore = sheetDatabase,
): Promise<CompanionOption[]> {
  const sheets = await listScopedSheets(rootId, owner, session, database);
  return sheets
    .filter((sheet) => isCompanionCalling(sheet.callingId))
    .map(({ companionIds, ...sheet }) => sheet);
}

/** Reverse navigation is derived from the same native relation, never a second mutable link. */
export async function listLinkedCharacters(
  companionId: string,
  owner: string | null | undefined,
  session: AccountSession,
  database: UseStore = sheetDatabase,
) {
  const sheets = await listScopedSheets(companionId, owner, session, database);
  return sheets
    .filter((sheet) => sheet.companionIds.includes(companionId))
    .map((sheet) => ({
      id: sheet.id,
      name: sheet.name,
      href: owner ? accountHref(sheet.id) : `/character/${encodeURIComponent(sheet.id)}`,
    }));
}

export function companionAbilities(
  abilities: Ability[],
  target: CompanionOption | null,
  abilityId?: string,
): Ability[] {
  const existing = abilityId
    ? abilities.find((ability) => ability.id === abilityId && ability.type === 'companion')
    : undefined;
  if (abilityId && !existing) throw new Error('This companion entry changed. Reopen the picker.');
  if (target && !isCompanionCalling(target.callingId))
    throw new Error('Choose an animal companion or familiar sheet.');
  if (target && existing && !isSheetCompanionAbility(existing))
    throw new Error('This ability does not use a separate companion sheet.');
  if (!existing && !target) throw new Error('Choose a companion entry to unlink.');
  const previous: Ability = existing ?? {
    id: crypto.randomUUID(),
    name: 'Companion',
    type: 'companion' as const,
  };
  const { companionSheetId, unresolvedCompanionId, ...base } = previous;
  const deferred =
    /^This (companion|familiar) has not been created yet\. Create it separately using \d+ Companion Perks(?: \(\d+ additional Perks?\))?\.$/.test(
      base.desc ?? '',
    );
  const replacement: Ability = {
    ...base,
    details: base.details || target?.calling || 'companion',
    ...(target ? { name: target.name || 'Unnamed companion', companionSheetId: target.id } : {}),
    desc: deferred
      ? target
        ? 'Your bonded companion.'
        : 'Choose a companion sheet when ready.'
      : base.desc,
  };
  return existing
    ? abilities.map((ability) => (ability.id === existing.id ? replacement : ability))
    : [...abilities, replacement];
}

/** Archive before changing the native relation; save through the current sheet controller. */
export async function saveCompanionLink(
  sheet: AsyncWritable<Character>,
  rootId: string,
  owner: string | null | undefined,
  session: AccountSession,
  selection: { abilityId?: string; targetId: string | null },
  database: UseStore = sheetDatabase,
) {
  const epoch = session.current().epoch;
  checkAccess(owner, session, epoch);
  await sheet.loaded;
  const original = snapshotState(get(sheet));
  if (original.id !== rootId || isEmpty(original)) throw new Error('The character is unavailable.');
  const expectedAbilities = canonical(original.abilities);
  let target: CompanionOption | null = null;
  if (selection.targetId) {
    if (selection.targetId === rootId) throw new Error('A character cannot be its own companion.');
    if (owner) {
      if (canSaveAccount(session, owner))
        await cacheAccountGraph(owner, selection.targetId, session, database);
      checkAccess(owner, session, epoch);
      const row = (await cachedAccount(owner, database)).find(
        (row) => row.id === selection.targetId,
      );
      if (!row || row.deleted || row.error?.code === 'not_found')
        throw new Error('The selected account character is unavailable.');
      target = option(row.character);
    } else {
      target = option(
        usableLocal(await read(`bw-sheet-${selection.targetId}`, database), selection.targetId),
      );
    }
  }
  if (target && !isCompanionCalling(target.callingId))
    throw new Error('Choose an animal companion or familiar sheet.');
  checkAccess(owner, session, epoch);
  const check = (current: Character) => {
    checkAccess(owner, session, epoch);
    if (current.id !== rootId || canonical(current.abilities) !== expectedAbilities)
      throw new Error(
        'The companion entry changed while the picker was open. Reopen it and try again.',
      );
  };
  check(get(sheet));
  const abilities = companionAbilities(original.abilities, target, selection.abilityId);
  await transaction(
    'readwrite',
    (store) => {
      check(get(sheet));
      store.put(
        {
          owner: owner ?? undefined,
          character: snapshotState(get(sheet)),
          at: Date.now(),
          reason: 'companion-link-change',
        },
        `bw-recovery:${owner ? 'account' : 'companion'}:${crypto.randomUUID()}`,
      );
    },
    database,
  );
  check(get(sheet));
  await sheet.update((current) => {
    check(current);
    return { ...current, abilities };
  });
}
