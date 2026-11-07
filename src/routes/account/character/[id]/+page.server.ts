import { callingManager } from '$lib/data/calling-manager';
import { enhancementManager } from '$lib/data/table-manager';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => ({
  id: params.id,
  storage: 'account' as const,
  callings: [...callingManager.getAll(), ...callingManager.getHidden()],
  enhancements: enhancementManager.getAll(),
});
