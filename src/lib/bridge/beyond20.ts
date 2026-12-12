import { Beyond20Transport } from '@ttrpg-tools/sheet-bridge/beyond20';
import { writable } from 'svelte/store';
import { sheetCard, sheetRoll } from './messages';

const key = 'brighter-worlds:beyond20';

export function createBeyond20(page?: Window) {
  const standalone = !!page && page.parent === page;
  const transport = standalone
    ? new Beyond20Transport({
        application: 'Brighter Worlds',
        document: page.document,
        url: page.location.origin,
      })
    : undefined;
  let enabled = false;
  try {
    enabled = standalone && page.localStorage.getItem(key) === 'true';
  } catch {
    // Storage is optional.
  }
  const state = writable({
    standalone,
    enabled,
    checking: standalone,
    available: false,
    error: '',
  });

  // Beyond20 injects its custom-domain script when the tab finishes loading.
  // Hydration and sheet navigation can both happen before that point.
  let deadline: ReturnType<typeof setTimeout> | undefined;
  function startGracePeriod() {
    deadline = setTimeout(() => {
      state.update((status) => ({ ...status, checking: false }));
    }, 2000);
  }
  function stopChecking() {
    clearTimeout(deadline);
    page?.removeEventListener('load', startGracePeriod);
  }
  if (standalone) {
    if (page.document.readyState === 'complete') startGracePeriod();
    else page.addEventListener('load', startGracePeriod, { once: true });
  }
  transport?.subscribe((available) => {
    if (available) stopChecking();
    state.update((status) => ({
      ...status,
      available,
      checking: !available && status.checking,
      error: '',
    }));
  });

  function updatePreference(value: boolean) {
    enabled = value;
    state.update((status) => ({ ...status, enabled, error: '' }));
  }

  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) updatePreference(event.newValue === 'true');
  }
  if (standalone) page.addEventListener('storage', onStorage);

  function setEnabled(value: boolean) {
    if (!transport) return;
    updatePreference(value);
    try {
      page?.localStorage.setItem(key, String(enabled));
    } catch {
      // Keep this tab's preference in memory.
    }
  }

  function send(publish: (client: Beyond20Transport) => boolean) {
    if (!enabled || !transport) return false;
    let sent = false;
    try {
      sent = publish(transport);
    } catch {
      // A rejected card must not interrupt play or other sharing channels.
    }
    state.update((status) => ({ ...status, error: sent ? '' : 'Could not send to Beyond20.' }));
    return sent;
  }

  return {
    subscribe: state.subscribe,
    setEnabled,
    roll: (...args: Parameters<typeof sheetRoll>) =>
      send((client) => client.publishRoll(sheetRoll(...args))),
    card: (...args: Parameters<typeof sheetCard>) =>
      send((client) => client.showDescription(sheetCard(...args))),
    dispose: () => {
      if (standalone) page.removeEventListener('storage', onStorage);
      stopChecking();
      transport?.dispose();
    },
  };
}

export const beyond20 = createBeyond20(typeof window === 'undefined' ? undefined : window);
