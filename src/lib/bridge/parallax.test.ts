import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { BridgeError, SheetBridge } from '@ttrpg-tools/sheet-bridge';
import { connect, displayedPortrait, type ParallaxSession } from './parallax';
import { worldSheet, readCharacter, importCharacter } from './world';
import fixture from '$lib/data/sheet-format/fixtures/sheet-v1.json';
const entity = { kind: 'character' as const, entityId: 'hero' };
const context = {
  worldId: 'world',
  participantId: 'player',
  role: 'player' as const,
  entity,
  documentId: 'hero',
};
it('negotiates with the real host, rejects wrong peers, scopes and origins and flushes native data', async () => {
  const origin = 'https://parallax.ttrpg.tools';
  const messages: unknown[] = [];
  const parent = {
    postMessage(data: unknown, target: string) {
      expect(target).toBe(origin);
      host.receive({ data, origin: 'https://brighterworlds.app', source: page });
    },
  };
  const page = Object.assign(new EventTarget(), { parent });
  let current: ParallaxSession | undefined;
  const stop = connect(
    page as unknown as Window,
    'hero',
    'world',
    (session) => (current = session),
  );
  const host = new SheetBridge({
    side: 'host',
    peer: page,
    origin: 'https://brighterworlds.app',
    providerId: 'brighter-worlds',
    application: { id: 'parallax', name: 'Parallax' },
    capabilities: [
      'actions-v1',
      'documents-v1',
      'lifecycle-v1',
      'metadata-v1',
      'items-v1',
      'rolls-v2',
      'statuses-v1',
      'document-events-v1',
    ],
    post(data) {
      if (data.type === 'host.hello') {
        for (const event of [
          { data, origin: origin + '.example', source: parent },
          { data, origin, source: {} },
          {
            data: {
              ...data,
              payload: { ...data.payload, context: { ...context, documentId: 'another' } },
            },
            origin,
            source: parent,
          },
        ]) {
          page.dispatchEvent(Object.assign(new Event('message'), event));
          expect(current).toBeUndefined();
        }
      }
      page.dispatchEvent(Object.assign(new Event('message'), { data, origin, source: parent }));
    },
    onRequest(operation, body) {
      messages.push({ operation, body });
      if (operation === 'document.load') throw new BridgeError('not-found', 'New sheet');
      if (operation === 'document.save') return { documentId: 'hero', revision: 1 };
      return {
        status:
          operation === 'roll.publish'
            ? 'recorded'
            : operation === 'item.show'
              ? 'shown'
              : 'updated',
      };
    },
  });
  try {
    host.open(context);
    expect(host.connected).toBe(true);
    const world = current!.world!;
    await world.load();
    expect(get(world.state)).toBe('empty');
    const character = readCharacter(fixture, 'hero');
    character.settings = { discordWebhook: 'secret', rollToBridge: true, rollToDiscord: true };
    character.statuses.add('dead');
    await expect(world.create({ ...character, id: 'wrong' })).rejects.toThrow();
    await world.create(character);
    await expect(world.create(character)).rejects.toThrow();
    current!.sync(character);
    const dataUrl = 'data:image/webp;base64,QUJD';
    const avatar = 'https://avatars.ttrpg.tools/mara';
    const action = {
      entity,
      source: { ...entity, application: 'parallax' },
      documentId: 'hero',
      entryId: 'hero',
      tokenId: 'hero',
      actionId: 'parallax-actor-portrait',
      payload: { dataUrl, preferActor: false },
    };
    const preview = (native?: string) => displayedPortrait(native, get(current!.portrait));
    await host.request('action.invoke', action);
    expect(preview()).toBe(dataUrl);
    expect(preview(avatar)).toBe(avatar);
    await host.request('action.invoke', { ...action, payload: { dataUrl, preferActor: true } });
    expect(preview(avatar)).toBe(dataUrl);
    await expect(
      host.request('action.invoke', {
        ...action,
        payload: { dataUrl: 'data:image/svg+xml;base64,QUJD', preferActor: true },
      }),
    ).rejects.toThrow();
    await expect(host.request('action.invoke', { ...action, entryId: 'other' })).rejects.toThrow();
    expect(preview(avatar)).toBe(dataUrl);
    await host.request('action.invoke', {
      ...action,
      payload: { dataUrl: null, preferActor: true },
    });
    expect(preview(avatar)).toBe(avatar);
    expect(preview()).toBeUndefined();
    current!.roll('Mara', 'STR', [6, 8], [3, 7]);
    current!.card('Mara', character.equipment[0]);
    expect(await host.request('sheet.flush', {})).toEqual({ status: 'saved' });
    expect(messages).toMatchObject([
      { operation: 'document.load' },
      {
        operation: 'document.save',
        body: { expectedRevision: 0, data: { id: 'hero', format: 'brighter-worlds.sheet' } },
      },
      { operation: 'metadata.update', body: { name: 'Mara' } },
      { operation: 'statuses.update', body: { statuses: expect.arrayContaining(['dead']) } },
      { operation: 'roll.publish', body: { result: { total: 7 } } },
      { operation: 'item.show', body: { card: { provider: 'brighter-worlds' } } },
    ]);
    expect(JSON.stringify(messages)).not.toContain('secret');
    host.close();
    expect(current).toBeUndefined();
  } finally {
    stop?.();
    host.dispose();
  }
});
it('validates imported sheets, remaps identity and does not follow browser companion IDs', async () => {
  const result = await importCharacter(new File([JSON.stringify(fixture)], 'hero.json'), 'copy');
  expect(result.id).toBe('copy');
  expect(result.abilities.find((a) => a.type === 'companion')).toMatchObject({
    unresolvedCompanionId: 'pip_01',
  });
  expect(() => readCharacter({ ...fixture, version: 2 }, 'hero')).toThrow();
});
it('keeps dirty edits on conflict and retries an uncertain write with the identical receipt before newer edits', async () => {
  const snapshot = {
    documentId: 'hero',
    revision: 4,
    entity,
    format: { id: 'brighter-worlds-sheet', version: 1 },
    data: fixture,
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(snapshot)
    .mockRejectedValueOnce(new BridgeError('unavailable', 'Timeout', true, 'request'))
    .mockResolvedValueOnce({ revision: 5 })
    .mockRejectedValueOnce(new BridgeError('conflict', 'Changed'));
  const world = worldSheet({ context, request } as unknown as SheetBridge, 'hero');
  await world.load();
  expect(get(world.state)).toBe('ready');
  await world.sheet.update((value) => ({ ...value, name: 'First' }));
  await expect(world.flush()).rejects.toThrow('Timeout');
  await world.sheet.update((value) => ({ ...value, name: 'Second' }));
  world.changed(6);
  await expect(world.flush()).rejects.toThrow('Changed');
  expect(request.mock.calls[2]).toEqual(request.mock.calls[1]);
  expect(request.mock.calls[3][1]).toMatchObject({ expectedRevision: 5, name: 'Second' });
  expect(get(world.sheet).name).toBe('Second');
  world.dispose();
});
