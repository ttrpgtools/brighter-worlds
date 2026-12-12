import { BridgeError, type SheetBridge } from '@ttrpg-tools/sheet-bridge';
import type { Requests, Snapshot } from '@ttrpg-tools/sheet-bridge/protocol';
import { get, writable, type Updater } from 'svelte/store';
import { portableCharacter } from '$lib/data/account-persistence';
import { getEmptySheet } from '$lib/data/sheet-manager';
import {
  assertSheet,
  hydrateSheet,
  imageRefs,
  validateBundle,
  canonical,
  utf8Size,
} from '$lib/data/sheet-format/codec';
import type { SheetBundleV1 } from '$lib/data/sheet-format/types';
import type { Character } from '$lib/types';
import { snapshotState } from '$lib/util/snapshot.svelte';

const format = { id: 'brighter-worlds-sheet', version: 1 };
export function readCharacter(data: unknown, id: string) {
  assertSheet(data);
  if (imageRefs(data).length) throw new Error('Replace embedded images with image URLs first.');
  // A copied world owns its identity. Never resolve a relation against the browser library.
  return hydrateSheet(data, new Map(), new Map([[data.id, id]]), new Set());
}

export async function importCharacter(file: File, id: string) {
  if (file.size > 16 * 1024 * 1024) throw new Error('Choose a smaller character backup.');
  const data = JSON.parse(await file.text());
  if (data?.format !== 'brighter-worlds.bundle') return readCharacter(data, id);
  await validateBundle(data);
  const bundle = data as SheetBundleV1;
  if (bundle.roots.length !== 1)
    throw new Error('Export just one character to copy into this world.');
  return readCharacter(
    bundle.sheets.find((sheet) => sheet.id === bundle.roots[0]),
    id,
  );
}

type Save = Requests['document.save'];
export function worldSheet(bridge: SheetBridge, id: string) {
  const value = writable<Character>(getEmptySheet());
  const state = writable<'loading' | 'empty' | 'ready' | 'failed'>('loading');
  const problem = writable('');
  const context = bridge.context!;
  const key = 'bw:parallax:' + JSON.stringify([context.worldId, context.participantId, id]);
  let revision = 0,
    edits = 0,
    saved = 0,
    disposed = false;
  let timer: ReturnType<typeof setTimeout>;
  let pending: { body: Save; requestId: string; edits: number } | undefined;
  let saving: Promise<void> | undefined;
  let loading = 0;
  function recover(data: unknown) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ revision, data }));
    } catch {
      /* Storage may be partitioned or disabled. */
    }
  }
  function clearRecovery() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Optional. */
    }
  }
  async function load(discard = false) {
    const started = edits;
    const generation = ++loading;
    if (!discard && edits !== saved) return;
    try {
      let snapshot: Snapshot | undefined;
      try {
        snapshot = await bridge.request('document.load', { documentId: id });
      } catch (error) {
        if (!(error instanceof BridgeError && error.code === 'not-found')) throw error;
      }
      if (disposed || generation !== loading || started !== edits || saving) return;
      if (
        snapshot &&
        (snapshot.format.id !== format.id ||
          snapshot.format.version !== format.version ||
          snapshot.entity.entityId !== id ||
          snapshot.entity.kind !== 'character' ||
          snapshot.documentId !== id)
      )
        throw new Error('This world sheet has an unsupported format or identity.');
      const remote = snapshot && readCharacter(snapshot.data, id);
      if (discard) {
        clearRecovery();
        pending = undefined;
        saved = edits;
      }
      revision = snapshot?.revision ?? 0;
      if (!discard && get(state) === 'loading') {
        let raw;
        try {
          raw = sessionStorage.getItem(key);
        } catch {
          /* Optional. */
        }
        if (raw) {
          const draft = JSON.parse(raw);
          if (
            Number.isSafeInteger(draft.revision) &&
            draft.revision >= 0 &&
            canonical(draft.data) !== canonical(snapshot?.data ?? null)
          ) {
            value.set(readCharacter(draft.data, id));
            state.set('ready');
            edits++;
            revision = draft.revision;
            problem.set(
              'Recovered unsaved edits. Retry saving or download a copy before reloading the world version.',
            );
            return;
          }
          clearRecovery();
        }
      }
      if (remote) value.set(remote);
      state.set(remote ? 'ready' : 'empty');
      problem.set('');
    } catch (error) {
      if (disposed || generation !== loading) return;
      if (get(state) === 'loading') state.set('failed');
      problem.set(error instanceof Error ? error.message : 'Could not open the world sheet.');
    }
  }
  async function set(next: Character) {
    if (disposed) return;
    ++loading;
    value.set(next);
    state.set('ready');
    const version = ++edits;
    clearTimeout(timer);
    timer = setTimeout(() => void flush().catch(() => {}), 400);
    try {
      const data = await portableCharacter(next);
      if (
        !disposed &&
        version === edits &&
        saved !== version &&
        utf8Size(JSON.stringify(data)) <= 262144
      )
        recover(data);
    } catch {
      /* flush reports validation failures. */
    }
  }
  async function drain() {
    while (!disposed && edits !== saved) {
      if (!pending) {
        const version = edits;
        const data = await portableCharacter(get(value));
        if (disposed) return;
        if (utf8Size(JSON.stringify(data)) > 262144)
          throw new Error('This character exceeds the 256 KiB world limit.');
        const name = data.character.name.trim().slice(0, 200);
        pending = {
          edits: version,
          requestId: crypto.randomUUID(),
          body: {
            entity: context.entity,
            documentId: id,
            expectedRevision: revision,
            format,
            data: data as unknown as Save['data'],
            ...(name && { name }),
          },
        };
      }
      const operation = pending;
      try {
        const result = await bridge.request('document.save', operation.body, {
          requestId: operation.requestId,
        });
        if (disposed) return;
        revision = result.revision;
        saved = operation.edits;
        pending = undefined;
        if (saved === edits) clearRecovery();
        problem.set('');
      } catch (error) {
        if (!(error instanceof BridgeError && error.requestId)) pending = undefined;
        throw error;
      }
    }
  }
  function flush() {
    clearTimeout(timer);
    saving ??= drain()
      .catch((error) => {
        problem.set(error instanceof Error ? error.message : 'Could not save the world sheet.');
        throw error;
      })
      .finally(() => {
        saving = undefined;
      });
    return saving;
  }
  function changed(next?: number) {
    if (next !== undefined && next <= revision) return;
    if (saving) {
      void saving.then(
        () => changed(next),
        () => {},
      );
      return;
    }
    if (edits === saved) void load();
  }
  return {
    sheet: {
      subscribe: value.subscribe,
      loaded: Promise.resolve(),
      set,
      update: (fn: Updater<Character>) => set(fn(get(value))),
    },
    async create(character: Character) {
      if (disposed || get(state) !== 'empty' || character.id !== id)
        throw new Error('This world character is no longer available for creation.');
      await set(character);
      await flush();
    },
    state,
    problem,
    load,
    flush,
    changed,
    async reload() {
      if (saving) return;
      clearTimeout(timer);
      await load(true);
    },
    draft: () =>
      JSON.stringify(snapshotState(get(value)), (_, v) => (v instanceof Set ? [...v] : v), 2),
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
export type WorldSheet = ReturnType<typeof worldSheet>;
