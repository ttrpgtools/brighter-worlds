import { callingManager } from '$lib/data/calling-manager';
const callingList = [...callingManager.getAll(), ...callingManager.getHidden()];
import { enhancementManager } from '$lib/data/table-manager';
import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { accountHref } from '$lib/data/account-client';

export const load: PageServerLoad = async function ({ params, url }) {
  if (url.searchParams.has('account')) redirect(307, accountHref(params.id));
  return {
    layout: { showMenu: false },
    id: params.id,
    storage: 'local' as const,
    callings: callingList,
    enhancements: enhancementManager.getAll(),
  };
};
