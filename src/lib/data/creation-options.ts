import type { Account, AccountSession } from './account-session';
export type CreationStorage = 'auto' | 'local' | 'account';
export function creationStorageMode(
  choice: CreationStorage,
  params: URLSearchParams,
  account: Account | null,
) {
  if (choice !== 'auto') return choice;
  const explicit = params.get('storage');
  if (explicit === 'local' || explicit === 'account') return explicit;
  return account?.user && account.allowed ? 'account' : 'local';
}
/** Presentation only: never authenticates a world or selects a world document. */
export function isEmbeddedCreation(params: URLSearchParams, framed = false) {
  return framed || ['parallax', 'foundry', 'frame'].includes(params.get('embed') ?? '');
}

export async function resolveCreationStorage(
  choice: CreationStorage,
  params: URLSearchParams,
  session: AccountSession,
) {
  const explicit = choice !== 'auto' ? choice : params.get('storage');
  if (explicit === 'local') return { storage: 'local' as const, owner: '' };
  const before = session.current().account;
  const intended = creationStorageMode(choice, params, before);
  await session.refresh();
  const account = session.current().account;
  const mode = intended === 'account' ? 'account' : creationStorageMode(choice, params, account);
  if (mode === 'account') {
    if (!account?.allowed || !account.user)
      throw new Error(
        'Sign in to an account with storage access before creating an account character.',
      );
    if (before?.user && before.user.id !== account.user.id)
      throw new Error('The account changed. Check your storage choice and try again.');
    return { storage: 'account' as const, owner: account.user.id };
  }
  return { storage: 'local' as const, owner: '' };
}
