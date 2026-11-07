import { expect, it } from 'vitest';
import {
  beginCalling,
  defaultImprovementTarget,
  improvementNeedsDescription,
  setFlyingPerk,
  buildCompanion,
} from './character-creation';
import { callingManager } from './calling-manager';
import { enhancementManager } from './table-manager';

const options = enhancementManager.getById('rt-animal-companion')!.options;
const chosen = (names: string[]) =>
  names.map((name) => ({ ...options.find((option) => option.name === name)!, type: 'perk' }));
it('adds/removes Flying without duplicating it or discarding other selected Perks', () => {
  const start = chosen(['Big', 'Fast']);
  const enabled = setFlyingPerk(start, options, true);
  expect(enabled.map((perk) => perk.name)).toEqual(['Big', 'Fast', 'Flying']);
  expect(setFlyingPerk(enabled, options, true)).toEqual(enabled);
  expect(setFlyingPerk(enabled, options, false)).toEqual(start);
  expect(start.map((perk) => perk.name)).toEqual(['Big', 'Fast']);
  expect(() =>
    buildCompanion(
      callingManager.getById('calling-animal')!,
      'Bird',
      enabled.map((perk) => perk.name),
      true,
    ),
  ).not.toThrow();
});
it('retains a full selection when flight is enabled and requires freeing a slot', () => {
  const selected = setFlyingPerk(chosen(['Big', 'Fast', 'Clever']), options, true);
  expect(selected.map((perk) => perk.name)).toEqual(['Big', 'Fast', 'Clever', 'Flying']);
  expect(() =>
    buildCompanion(
      callingManager.getById('calling-animal')!,
      'Bird',
      selected.map((perk) => perk.name),
      true,
    ),
  ).toThrow('3 different');
});
it('chooses a sole Grimblade target and the Artificer’s forced Tool while leaving multi-item choices open', () => {
  const grimblade = beginCalling(callingManager.getById('calling-grimblade')!, [], []);
  expect(defaultImprovementTarget(grimblade, 0)).toBe(grimblade.equipment![0].id);
  const artificer = beginCalling(callingManager.getById('calling-artificer')!, [], []);
  expect(defaultImprovementTarget(artificer, 0)).toBe(artificer.equipment![2].id);
  expect(defaultImprovementTarget(artificer, 1)).toBe('');
  expect(['Ward', 'Locomoting', 'Detecting', 'Special'].every(improvementNeedsDescription)).toBe(
    true,
  );
  expect(['Deadly', 'Heavy', 'Light', 'Paired'].some(improvementNeedsDescription)).toBe(false);
});
