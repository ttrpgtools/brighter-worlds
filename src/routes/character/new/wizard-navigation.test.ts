import { expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { callingManager } from '$lib/data/calling-manager';
import type { AccountSession } from '$lib/data/account-session';
import { WizardBuilder, createWizard } from './wizard.svelte';
vi.mock('$app/environment', () => ({ browser: true, building: false, dev: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

it('preserves initial automatic storage defaults and propagates explicit embedded preferences after selection', () => {
  const builder = new WizardBuilder({} as AccountSession);
  const wizard = createWizard(builder);
  expect(goto).not.toHaveBeenCalled();
  builder.configure('local', '', true);
  wizard.send('setCalling', callingManager.getById('calling-witch')!, [], []);
  expect(goto).toHaveBeenLastCalledWith('/character/new/attributes?storage=local&embed=frame');
});

it('keeps world steps in the same frame and never redirects an unfinished character', () => {
  vi.clearAllMocks();
  const save = vi.fn(async () => {});
  const builder = new WizardBuilder({} as AccountSession, { id: 'hero', save });
  const wizard = createWizard(builder);
  wizard.send('setCalling', callingManager.getById('calling-bag-bones')!, [], []);
  wizard.send('setAttrs', { str: 4, dex: 8, wil: 6 }, 'Pip');
  expect(wizard.current).toBe('equipment');
  expect(builder.sheet.grit).toEqual({ current: 4, max: 4 });
  wizard.send('setEquipment', []);
  expect(wizard.current).toBe('equipment');
  wizard.send('reset');
  expect(save).not.toHaveBeenCalled();
  expect(goto).not.toHaveBeenCalled();
});
