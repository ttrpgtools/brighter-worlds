import type { Ability } from '$lib/types';
export const companionCallingIds = new Set(['calling-animal', 'calling-witch-familiar']);
export const isCompanionCalling = (id: string) => companionCallingIds.has(id);
// A named incorporeal spirit, not an independently acting creature sheet.
export const DEMON_ABILITY_ID = 'ability-cZE7eJiYXtIlJoDGlR8';
export function isSheetCompanionAbility(ability: Pick<Ability, 'id' | 'type'>) {
  return ability.type === 'companion' && ability.id !== DEMON_ABILITY_ID;
}
