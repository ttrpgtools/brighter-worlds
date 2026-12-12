<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import CharacterSheet from './CharacterSheet.svelte';
  import type { PageData } from '../../routes/parallax/[storage]/[id]/$types';
  import type { ParallaxSession } from '$lib/bridge/parallax';
  import { importCharacter, type WorldSheet } from '$lib/bridge/world';
  import WorldWizard from '../../routes/character/new/WorldWizard.svelte';
  import { download } from '$lib/util/download';
  import { portableCharacter } from '$lib/data/account-persistence';
  import { get } from 'svelte/store';
  let { world, data, parallax }: { world: WorldSheet; data: PageData; parallax: ParallaxSession } =
    $props();
  const { state: stateValue, problem } = untrack(() => world);
  let error = $state('');
  let busy = $state(false);
  let discarding = $state(false);
  onMount(() => {
    void world.load();
  });
  async function importBackup(file: File) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const character = await importCharacter(file, data.id);
      if ($stateValue === 'empty') await world.create(character);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Could not create this character.';
    } finally {
      busy = false;
    }
  }
  async function backup() {
    try {
      download(
        JSON.stringify(await portableCharacter(get(world.sheet)), null, 2),
        'brighter-worlds.sheet.json',
      );
    } catch {
      download(world.draft(), 'brighter-worlds-recovery.json');
    }
  }
</script>

{#if $problem}
  <div
    class="flex flex-wrap items-center justify-center gap-3 bg-amber-100 p-3 text-sm text-amber-950"
    role="alert"
  >
    {$problem}
    {#if $stateValue === 'ready'}
      <button type="button" class="underline" onclick={() => world.flush().catch(() => {})}
        >Retry save</button
      >
      <button type="button" class="underline" onclick={backup}>Download draft</button>
      {#if discarding}
        <button
          type="button"
          class="underline"
          onclick={() => {
            discarding = false;
            void world.reload();
          }}>Discard edits and reload</button
        >
        <button type="button" class="underline" onclick={() => (discarding = false)}>Cancel</button>
      {:else}
        <button type="button" class="underline" onclick={() => (discarding = true)}
          >Use world version</button
        >
      {/if}
    {:else}
      <button type="button" class="underline" onclick={() => world.load()}>Retry</button>
    {/if}
  </div>
{/if}
{#if $stateValue === 'loading'}
  <p class="p-6 text-center" role="status">Opening world character…</p>
{:else if $stateValue === 'empty'}
  <WorldWizard {data} {world}>
    <details class="mb-4 w-full max-w-md text-sm">
      <summary class="cursor-pointer text-center underline">Import an existing character</summary>
      <div class="mt-3 space-y-2">
        <label class="block font-semibold"
          >Copy a character from a backup
          <input
            class="mt-2 block w-full text-sm"
            type="file"
            accept=".json"
            disabled={busy}
            onchange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void importBackup(file);
            }}
          />
        </label>
        <p class="text-sm">
          Choose a single character export with URL images. Only the selected character is copied.
          Companion sheets stay separate.
        </p>
      </div>
      {#if error}<p role="alert">{error}</p>{/if}
    </details>
  </WorldWizard>
{:else if $stateValue === 'ready'}
  <CharacterSheet data={{ ...data, parallax }} />
{/if}
