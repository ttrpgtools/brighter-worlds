import { issueGrant } from '$lib/server/ankh';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async (event) => ({
  ...(await issueGrant(event)),
  layout: { showFooter: false, showMenu: false },
});
