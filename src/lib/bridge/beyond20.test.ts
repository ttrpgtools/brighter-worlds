import { showToast, toast } from '$lib/ui/toast';
import { watchBeyond20 } from './notifications';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { validRichRoll } from '@ttrpg-tools/sheet-bridge/rolls';
import { createBeyond20 } from './beyond20';
import { sheetRoll } from './messages';

function browser(loaded = true, framed = false) {
  const document = Object.assign(new EventTarget(), {
    readyState: 'complete',
    documentElement: { hasAttribute: (key: string) => loaded && key === 'data-beyond20-loaded' },
  });
  const messages: unknown[] = [];
  document.addEventListener('Beyond20_SendMessage', (event) =>
    messages.push(...(event as CustomEvent).detail),
  );
  const storage = new Map<string, string>();
  const page = Object.assign(new EventTarget(), {
    document,
    location: new URL('https://example.org/character/private-id?token=private-token'),
    localStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  });
  Object.assign(page, { parent: framed ? {} : page });
  return { page, document, messages, connect: () => createBeyond20(page as unknown as Window) };
}

it('sends a single resolved roll with the first highest die kept, only after opt-in', () => {
  const { connect, messages, page } = browser();
  const client = connect();
  const roll = () => client.roll('Pip', 'Save', [6, 8, 12], [2, 7, 7]);
  expect(roll()).toBe(false);
  client.setEnabled(true);
  expect(roll()).toBe(true);
  expect(messages).toMatchObject([
    {
      action: 'rendered-roll',
      character: 'Pip',
      attack_rolls: [
        {
          total: 7,
          parts: [
            { rolls: [{ roll: 2, discarded: true }] },
            { rolls: [{ roll: 7, discarded: false }] },
            { rolls: [{ roll: 7, discarded: true }] },
          ],
        },
      ],
    },
  ]);
  expect(JSON.stringify(messages)).not.toContain('private-');
  expect(get(connect()).enabled).toBe(true);
  page.dispatchEvent(
    Object.assign(new Event('storage'), { key: 'brighter-worlds:beyond20', newValue: 'false' }),
  );
  expect(roll()).toBe(false);
});

it('never queues missed events and only shares public card fields', () => {
  const { connect, document, messages } = browser(false);
  const client = connect();
  client.setEnabled(true);
  expect(client.roll('Pip', 'Save', [6], [5])).toBe(false);
  document.dispatchEvent(new Event('Beyond20_NewSettings'));
  expect(messages).toHaveLength(0);
  expect(
    client.card('Pip', {
      name: 'Torch',
      id: 'private-id',
      image: 'private-url',
      desc: 'Light',
      damage: 6,
    }),
  ).toBe(true);
  expect(client.card('Pip', { name: 'Cloud', id: 'private-id', type: 'spell' })).toBe(true);
  expect(messages).toHaveLength(2);
  expect(JSON.stringify(messages)).not.toContain('private-');
  expect(JSON.stringify(messages)).toContain('Damage');
  expect(client.card('Pip', { id: 'x', name: 'x'.repeat(201) })).toBe(false);
  expect(get(client).error).toBeTruthy();
  client.dispose();
  expect(client.roll('Pip', 'Save', [6], [5])).toBe(false);
});

it('keeps SSR and embedded sessions silent', () => {
  for (const client of [createBeyond20(), browser(true, true).connect()]) {
    client.setEnabled(true);
    expect(get(client).enabled).toBe(false);
    expect(client.roll('Pip', 'Save', [6], [5])).toBe(false);
  }
});

it('represents automatic failure without inventing a die', () => {
  const result = sheetRoll('Pip', 'Automatic failure', [], []);
  expect(validRichRoll(result)).toBe(true);
  expect(result).toMatchObject({ total: 0, dice: [] });
});

describe('Beyond20 toasts', () => {
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('warns on opt-in, expires, and clears when the extension connects', () => {
    vi.useFakeTimers();
    const { connect, document } = browser(false);
    const client = connect();
    const stop = watchBeyond20(client);
    vi.advanceTimersByTime(2000);
    client.setEnabled(true);
    expect(get(toast)).toContain('Beyond20 not detected');
    vi.advanceTimersByTime(5000);
    expect(get(toast)).toBe('');
    client.roll('Pip', 'Save', [6], [3]);
    expect(get(toast)).toContain('Beyond20 not detected');
    document.dispatchEvent(new Event('Beyond20_Loaded'));
    expect(get(toast)).toBe('');
    client.card('Pip', { name: 'x'.repeat(201), id: 'x' });
    expect(get(toast)).toBe('Could not send to Beyond20.');
    client.setEnabled(false);
    expect(get(toast)).toBe('');
    stop();
  });

  it('waits for page completion and accepts delayed injection without replaying a missed roll', () => {
    vi.useFakeTimers();
    const { connect, document, page, messages } = browser(false);
    document.readyState = 'interactive';
    const client = connect();
    client.setEnabled(true);
    const stop = watchBeyond20(client);
    vi.advanceTimersByTime(8000);
    expect(get(toast)).toBe('');
    page.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(1800);
    expect(get(toast)).toBe('');
    expect(client.roll('Pip', 'Save', [6], [4])).toBe(false);
    expect(get(toast)).toContain('not sent');
    document.dispatchEvent(new Event('Beyond20_Loaded'));
    vi.advanceTimersByTime(1000);
    expect(get(toast)).toBe('');
    expect(messages).toHaveLength(0);
    expect(client.roll('Pip', 'Save', [6], [4])).toBe(true);
    expect(messages).toHaveLength(1);
    stop();
  });

  it('allows late detection and leaves newer unrelated toasts alone on navigation', () => {
    vi.useFakeTimers();
    const { connect, document } = browser(false);
    const client = connect();
    client.setEnabled(true);
    const stop = watchBeyond20(client);
    expect(get(toast)).toBe('');
    document.dispatchEvent(new Event('Beyond20_Loaded'));
    vi.advanceTimersByTime(2000);
    expect(get(toast)).toBe('');
    client.card('Pip', { name: 'x'.repeat(201), id: 'x' });
    vi.advanceTimersByTime(3000);
    showToast('Another message');
    stop();
    vi.advanceTimersByTime(2000);
    expect(get(toast)).toBe('Another message');
    vi.advanceTimersByTime(3000);
    expect(get(toast)).toBe('');
  });
});
