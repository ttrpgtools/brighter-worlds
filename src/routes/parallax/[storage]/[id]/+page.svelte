<script lang="ts">
  import { onMount } from 'svelte';
  import { createSheetCache, getList } from '$lib/data/sheet-manager';
  import { connect, type ParallaxSession } from '$lib/bridge/parallax';
  import AccountCharacter from '$lib/sheet/AccountCharacter.svelte';
  import WorldCharacter from '$lib/sheet/WorldCharacter.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
  createSheetCache();
  getList();
  let connection = $state.raw<ParallaxSession>();
  let waiting = $state(true);
  onMount(() => {
    const timeout = setTimeout(() => (waiting = false), 6000);
    const stop = connect(window, data.id, data.storage, (next) => {
      clearTimeout(timeout);
      waiting = false;
      connection = next;
    });
    return () => {
      clearTimeout(timeout);
      stop?.();
    };
  });
</script>

{#key connection}
  {#if connection?.world}
    <WorldCharacter {data} parallax={connection} world={connection.world} />
  {:else if connection && data.storage === 'account'}
    <AccountCharacter {data} parallax={connection} />
  {:else}
    <p class="p-6 text-center" role="status">
      {waiting ? 'Connecting to Parallax…' : 'Open this sheet from its character in Parallax.'}
    </p>
  {/if}
{/key}
