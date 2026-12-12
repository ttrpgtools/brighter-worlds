<script lang="ts">
  import '../app.css';
  import { toast } from '$lib/ui/toast';
  import Footer from '$lib/Footer.svelte';
  import { page } from '$app/state';
  import { getEncounterStates, getTabManager } from '$lib/data/ui-state';
  import SiteMenu from '$lib/SiteMenu.svelte';
  import { getSettings } from '$lib/data/settings';
  import { provideAccountSession } from '$lib/data/account-session';
  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();

  getTabManager();
  getEncounterStates();
  getSettings();
  provideAccountSession();
</script>

{@render children?.()}
{#if page.data?.layout?.showFooter ?? true}
  <Footer />
{/if}
{#if page.data?.layout?.showMenu ?? true}
  <div class="absolute top-2 right-2 z-30">
    <SiteMenu />
  </div>
{/if}

<div
  role="status"
  aria-atomic="true"
  class="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[1100] flex justify-center px-4"
>
  {#if $toast}
    <div
      class="max-w-md rounded-lg bg-gray-900 px-4 py-3 text-center text-sm font-medium text-white shadow-lg ring-1 ring-white/20 dark:bg-gray-100 dark:text-gray-900"
    >
      {$toast}
    </div>
  {/if}
</div>
