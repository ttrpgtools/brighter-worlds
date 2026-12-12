<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
  onMount(() => {
    window.opener?.postMessage(
      { type: 'ankh-embed-grant', grant: data.grant, embedSessionId: data.embedSessionId },
      window.location.origin,
    );
    window.close();
  });
</script>

<p class="p-6">Completing sign-in…</p>
