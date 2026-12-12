import { SheetBridge, BridgeError } from '@ttrpg-tools/sheet-bridge';
import { writable } from 'svelte/store';
import type { Capability, Context, ActionInvocation } from '@ttrpg-tools/sheet-bridge/protocol';
import { parallaxHosts } from './hosts';
import { showToast } from '$lib/ui/toast';
import { KNOWN_STATUSES } from '$lib/const';
import { isEmpty, type Character } from '$lib/types';
import { sheetRoll, sheetCard } from './messages';
import { worldSheet } from './world';

const application = { id: 'brighter-worlds', name: 'Brighter Worlds' };
export type ParallaxSession = ReturnType<typeof session>;

interface ActorPortrait {
  dataUrl: string | null;
  preferActor: boolean;
}

export function displayedPortrait(avatar?: string, actor?: ActorPortrait) {
  return actor?.dataUrl && (actor.preferActor || !avatar) ? actor.dataUrl : avatar;
}

function session(bridge: SheetBridge, context: Context) {
  const entity = context.entity;
  const world = context.documentId ? worldSheet(bridge, context.documentId) : undefined;
  // Only the native avatar belongs in the portable document and outbound metadata.
  const portrait = writable<ActorPortrait | undefined>(undefined);
  let lastMetadata = '',
    lastStatuses = '',
    sequence = 0;
  let active = true;
  const supports = (capability: Capability) => active && bridge.capabilities.includes(capability);
  const report = (what: string) => {
    if (active) showToast('Could not send ' + what + ' to Parallax.');
  };
  return {
    flushAccount: undefined as (() => Promise<void>) | undefined,
    world,
    portrait: { subscribe: portrait.subscribe },
    receivePortrait(action: ActionInvocation) {
      if (
        !active ||
        !world ||
        action.actionId !== 'parallax-actor-portrait' ||
        action.documentId !== context.documentId ||
        action.entryId !== context.documentId ||
        action.source.application !== 'parallax' ||
        action.source.kind !== 'character' ||
        action.source.entityId !== context.documentId
      )
        throw new BridgeError('unsupported', 'Unavailable sheet action.');
      const payload = action.payload;
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('dataUrl' in payload) ||
        !('preferActor' in payload) ||
        typeof payload.preferActor !== 'boolean' ||
        (payload.dataUrl !== null &&
          (typeof payload.dataUrl !== 'string' ||
            payload.dataUrl.length > 15000 ||
            !/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(payload.dataUrl)))
      )
        throw new BridgeError('invalid', 'Invalid actor portrait.');
      portrait.set({ dataUrl: payload.dataUrl, preferActor: payload.preferActor });
    },
    supports,
    dispose() {
      active = false;
      portrait.set(undefined);
      world?.dispose();
    },
    sync(character: Character) {
      if (isEmpty(character) || character.id !== entity.entityId) return;
      const name = character.name.trim().slice(0, 200) || 'Unnamed character';
      const imageUrl =
        character.avatar &&
        character.avatar.length <= 2048 &&
        /^https:\/\/(?:avatars\.ttrpg\.tools|brighterworlds\.app)\//.test(character.avatar)
          ? character.avatar
          : undefined;
      const metadata = JSON.stringify([name, imageUrl]);
      if (supports('metadata-v1') && lastMetadata !== metadata) {
        lastMetadata = metadata;
        void bridge
          .request('metadata.update', { entity, name, ...(imageUrl && { imageUrl }) })
          .catch(() => {
            if (lastMetadata === metadata) lastMetadata = '';
            report('name');
          });
      }
      const statuses = [...character.statuses].filter((status) => KNOWN_STATUSES.has(status));
      const key = JSON.stringify(statuses);
      if (supports('statuses-v1') && lastStatuses !== key) {
        lastStatuses = key;
        void bridge
          .request('statuses.update', { entity, sequence: ++sequence, statuses })
          .catch(() => {
            if (lastStatuses === key) lastStatuses = '';
            report('statuses');
          });
      }
    },
    roll(...args: Parameters<typeof sheetRoll>) {
      if (!supports('rolls-v2')) return report('roll');
      const result = sheetRoll(...args);
      result.characterName = result.characterName.slice(0, 200);
      result.label = result.label.slice(0, 200);
      void bridge.request('roll.publish', { entity, result }).catch(() => report('roll'));
    },
    card(...args: Parameters<typeof sheetCard>) {
      if (!supports('items-v1')) return report('card');
      const { title, description } = sheetCard(...args);
      void bridge
        .request('item.show', {
          entity,
          card: {
            provider: application.id,
            name: title.slice(0, 200),
            description: description.slice(0, 4000),
          },
        })
        .catch(() => report('card'));
    },
  };
}

export function connect(
  page: Window,
  id: string,
  storage: 'world' | 'account',
  update: (current?: ParallaxSession) => void,
) {
  if (page === page.parent) return;
  const entity = { kind: 'character' as const, entityId: id };
  let current: ParallaxSession | undefined;
  let bridge: SheetBridge | undefined;
  function receive(event: MessageEvent) {
    if (event.source !== page.parent || !parallaxHosts.includes(event.origin)) return;
    if (event.data?.type === 'host.hello') {
      const context = event.data.payload?.context;
      if (
        context?.entity?.kind !== entity.kind ||
        context.entity.entityId !== id ||
        context.documentId !== (storage === 'world' ? id : undefined)
      )
        return;
    }
    if (!bridge) {
      const candidate: SheetBridge = new SheetBridge({
        side: 'sheet',
        application,
        entity,
        peer: page.parent,
        origin: event.origin,
        capabilities: [
          'rolls-v2',
          'metadata-v1',
          'items-v1',
          'statuses-v1',
          'lifecycle-v1',
          ...(storage === 'world'
            ? (['documents-v1', 'document-events-v1', 'actions-v1'] as const)
            : []),
        ],
        onSession(context, capabilities) {
          current?.dispose();
          current =
            context && (storage === 'account' || capabilities.includes('documents-v1'))
              ? session(candidate, context)
              : undefined;
          update(current);
        },
        onDocumentChange(change) {
          current?.world?.changed(change.revision);
        },
        async onRequest(operation, body, scope) {
          if (operation === 'action.invoke' && current && !scope.signal.aborted) {
            current.receivePortrait(body as ActionInvocation);
            return { status: 'applied' };
          }
          if (operation !== 'sheet.flush' || !current)
            throw new BridgeError('unsupported', 'Unavailable operation.');
          if (current.world) await current.world.flush();
          else await current.flushAccount?.();
          return { status: 'saved' };
        },
      });
      if (candidate.receive(event)) bridge = candidate;
    } else bridge.receive(event);
  }
  page.addEventListener('message', receive);
  return () => {
    page.removeEventListener('message', receive);
    bridge?.dispose();
  };
}
