<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { getAccountSession, canReadAccount } from '$lib/data/account-session';
  import { listLinkedCharacters } from '$lib/data/companion-links';
  let { id, owner }: { id: string; owner?: string | null } = $props();
  const session = getAccountSession();
  let links = $state<Awaited<ReturnType<typeof listLinkedCharacters>>>([]);
  let error = $state('');
  let loading = $state(true);
  let epoch = $state(-1);
  let disposed = false;
  let sequence = 0;
  const accessible = $derived(
    !owner || ($session.epoch === epoch && canReadAccount(session, owner)),
  );
  async function refresh() {
    const request = ++sequence;
    const requestedEpoch = session.current().epoch;
    loading = true;
    error = '';
    try {
      const result = await listLinkedCharacters(id, owner, session);
      if (disposed || request !== sequence || (owner && session.current().epoch !== requestedEpoch))
        return;
      epoch = requestedEpoch;
      links = result;
    } catch {
      if (!disposed && request === sequence) error = 'Linked characters could not be loaded.';
    } finally {
      if (!disposed && request === sequence) loading = false;
    }
  }
  onMount(() => {
    void refresh();
    return () => {
      disposed = true;
      sequence++;
    };
  });
</script>

<svelte:window onfocus={refresh} />
{#if accessible && links.length}
  <nav
    aria-label="Linked characters"
    class="min-w-0 max-w-32 flex items-center gap-2 overflow-x-auto whitespace-nowrap text-sm"
  >
    {#each links as link (link.id)}
      <a
        class="shrink-0 max-w-32 truncate p-1 text-primary-500 underline-offset-4 hover:underline"
        title={`Return to ${link.name || 'Unnamed character'}`}
        href={resolve(owner ? '/account/character/[id]' : '/character/[id]', { id: link.id })}
        >← {link.name || 'Unnamed character'}</a
      >
    {/each}
  </nav>
{:else if error}
  <button
    type="button"
    class="whitespace-nowrap p-1 text-sm text-primary-500 underline"
    title={error}
    aria-label={`${error} Retry linked characters`}
    onclick={refresh}
    disabled={loading}>Retry links</button
  >
{/if}
