import type { AccountSession } from './account-session';

/** URL identity is only the document ID; verified session state selects the private cache. */
export async function accountSheetIdentity(session: AccountSession) {
  await session.refresh();
  const current = session.current();
  const owner = current.account?.user?.id || current.offlineOwner;
  if (!owner)
    throw new Error(
      'Sign in to open this account character. Browser characters are available in your character library.',
    );
  return { owner, epoch: current.epoch };
}
