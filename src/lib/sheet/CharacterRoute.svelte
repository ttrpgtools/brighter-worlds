<script lang="ts">
  import { onMount, type ComponentProps } from 'svelte';
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import SiteMenu from '$lib/SiteMenu.svelte';
  import CharacterSheet from './CharacterSheet.svelte';
  import { readPromotion } from '$lib/data/account-promotion';
  import { getAccountSession, canReadAccount } from '$lib/data/account-session';
  import { accountSheetIdentity } from '$lib/data/account-sheet-route';
  let {
    data,
  }: {
    data: ComponentProps<typeof CharacterSheet>['data'] & { storage?: 'local' | 'account' };
  } = $props();
  const session = getAccountSession();
  let ready = $state(false);
  let identity = $state<{ owner: string; epoch: number }>();
  let error = $state('');
  let checking = $state(false);
  let disposed = false;
  const accessible = $derived(
    identity && $session.epoch === identity.epoch && canReadAccount(session, identity.owner),
  );
  async function openAccount() {
    checking = true;
    error = '';
    ready = false;
    try {
      const current = await accountSheetIdentity(session);
      if (disposed) return;
      identity = current;
      ready = true;
    } catch (cause) {
      if (!disposed)
        error =
          cause instanceof Error ? cause.message : 'This account character could not be opened.';
    } finally {
      if (!disposed) checking = false;
    }
  }
  onMount(() => {
    if (data.storage === 'account') void openAccount();
    else
      void (async () => {
        try {
          const promoted = await readPromotion(data.id);
          if (disposed) return;
          if (promoted) {
            await goto(resolve('/account/character/[id]', { id: promoted.id }), {
              replaceState: true,
            });
            return;
          }
          ready = true;
        } catch {
          if (!disposed)
            error = 'This character’s storage could not be checked. Reload to try again.';
        }
      })();
    return () => {
      disposed = true;
    };
  });
</script>

{#if !ready || (data.storage === 'account' && !accessible)}
  <div class="absolute top-2 right-4 z-30"><SiteMenu /></div>
{/if}

{#if data.storage === 'account'}
  {#if ready && accessible && identity}
    {#key `${identity.owner}:${identity.epoch}:${data.id}`}
      <CharacterSheet data={{ ...data, owner: identity.owner }} />
    {/key}
  {:else}
    <div class="p-8 pr-16 space-y-4">
      <p role={error || ready ? 'alert' : 'status'}>
        {error ||
          (ready
            ? 'The account changed. Open this character again for the current account.'
            : 'Checking account access…')}
      </p>
      {#if !checking}
        <button type="button" class="btn" onclick={openAccount}>Open for current account</button>
        <a href={resolve('/character')}>Your characters</a>
      {/if}
    </div>
  {/if}
{:else if error}<p class="p-8" role="alert">{error}</p>{:else if ready}<CharacterSheet
    {data}
  />{/if}
