<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { WorldSheet } from '$lib/bridge/world';
  import type { PageData } from '../../parallax/[storage]/[id]/$types';
  import { getWizard, STEP } from './wizard.svelte';
  import Callings from './+page.svelte';
  import Attributes from './attributes/+page.svelte';
  import Enhancements from './enhancements/+page.svelte';
  import Equipment from './equipment/+page.svelte';
  import Magic from './magic/+page.svelte';

  let { data, world, children }: { data: PageData; world: WorldSheet; children: Snippet } =
    $props();
  const [wizard, builder] = getWizard(untrack(() => ({ id: data.id, save: world.create })));
  let resetting = $state(false);
  function top() {
    window.scrollTo(0, 0);
  }
</script>

<main class="mx-auto flex max-w-7xl flex-col items-center gap-2 px-4 py-5 sm:px-8">
  {#key wizard.current}
    <h1 class="text-center font-title text-3xl" {@attach top}>
      {builder.sheet.calling?.name ?? 'Create a Brighter Worlds Character'}
    </h1>
    {#if wizard.current !== STEP.CALLING && wizard.current !== STEP.DONE}
      <div class="mb-3 flex flex-wrap justify-center gap-3 text-sm">
        {#if resetting}
          <button
            class="underline"
            onclick={() => {
              resetting = false;
              wizard.send('reset');
            }}>Discard draft and start over</button
          >
          <button class="underline" onclick={() => (resetting = false)}>Cancel</button>
        {:else}
          <button class="underline" onclick={() => (resetting = true)}>Start over</button>
        {/if}
      </div>
    {/if}
    {#if builder.error}<p role="alert" class="max-w-prose text-red-700 dark:text-red-300">
        {builder.error}
      </p>{/if}
    {#if wizard.current === STEP.CALLING}
      {@render children()}
      <Callings
        data={{
          list: data.callings.filter((c) => !c.hidden),
          spells: data.spells,
          rituals: data.rituals,
        }}
      />
    {:else if wizard.current === STEP.ATTRIBUTES}
      <Attributes />
    {:else if wizard.current === STEP.ENHANCEMENTS}
      <Enhancements />
    {:else if wizard.current === STEP.EQUIPMENT}
      <Equipment />
    {:else if wizard.current === STEP.MAGIC}
      <Magic {data} />
    {:else if builder.working}
      <p role="status">Saving in Parallax…</p>
    {:else if builder.error}
      <button class="btn" onclick={() => builder.finish()}>Retry save</button>
      <button class="underline" onclick={() => builder.backup()}>Download draft</button>
    {/if}
  {/key}
</main>
