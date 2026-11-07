import { callingManager } from '$lib/data/calling-manager';
import { enhancementManager } from '$lib/data/table-manager';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
  companions: callingManager.getHidden(),
  enhancements: enhancementManager.getById('rt-animal-companion')!,
});
