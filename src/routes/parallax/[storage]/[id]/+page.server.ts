import { callingManager } from '$lib/data/calling-manager';
import { enhancementManager } from '$lib/data/table-manager';
import { spellManager, ritualManager } from '$lib/data/magic-manager';
import { validSheetId } from '$lib/data/legacy-sheet';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
  const storage = params.storage;
  if ((storage !== 'account' && storage !== 'world') || !validSheetId(params.id)) error(404);
  return {
    layout: { showMenu: false, showFooter: false },
    storage: storage as 'world' | 'account',
    id: params.id,
    callings: [...callingManager.getAll(), ...callingManager.getHidden()],
    enhancements: enhancementManager.getAll(),
    spells: spellManager.getAll(),
    rituals: ritualManager.getAll(),
  };
};
