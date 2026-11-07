<script lang="ts">
  import { page } from '$app/state';
  import { untrack } from 'svelte';
  import CreationStorage from '$lib/CreationStorage.svelte';
  import {
    resolveCreationStorage,
    type CreationStorage as StorageChoice,
  } from '$lib/data/creation-options';
  import { resolve } from '$app/paths';
  import { getAccountSession } from '$lib/data/account-session';
  import CompanionBuilder from '$lib/sheet/CompanionBuilder.svelte';
  import HomeLink from '$lib/HomeLink.svelte';
  import Button from '$lib/ui/button.svelte';
  import { WizardBuilder } from '../../new/wizard.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const session = getAccountSession();
  const builder = new WizardBuilder(session);
  let templateId = $state(untrack(() => page.url.searchParams.get('template') ?? ''));
  let storageChoice: StorageChoice = $state('auto');
  let starting = $state(false);
  let template = $derived(data.companions.find((calling) => calling.id === templateId));

  async function create(name: string, perks: string[], flies: boolean) {
    if (!template || starting || builder.working) return;
    starting = true;
    builder.error = '';
    try {
      const destination = await resolveCreationStorage(
        storageChoice,
        page.url.searchParams,
        session,
      );
      builder.configure(destination.storage, destination.owner);
      builder.prepareCompanion(template, name, perks, flies);
      await builder.finish();
    } catch (caught) {
      builder.error =
        caught instanceof Error ? caught.message : 'The companion could not be created.';
    } finally {
      starting = false;
    }
  }
</script>

<svelte:head><title>New Companion :: Brighter Worlds Online</title></svelte:head>
<HomeLink />
<main class="flex flex-col items-center gap-6 px-4 pb-8 pt-16 sm:px-8">
  <h2 class="text-center font-title text-4xl">Create a Companion</h2>
  <p class="max-w-prose text-center">
    Create an animal companion or a Witch’s familiar as its own character. You can start a new
    companion without recreating another character.
  </p>
  {#if !builder.ready}<CreationStorage bind:value={storageChoice} disabled={starting} />{/if}
  {#if builder.error}<p role="alert" class="max-w-prose text-red-700 dark:text-red-300">
      {builder.error}
    </p>{/if}
  {#if builder.ready}
    <div class="space-y-4 py-6 text-center" aria-busy={builder.working}>
      {#if builder.working}<p role="status">Creating your companion…</p>
      {:else if builder.error}
        <div class="flex flex-wrap justify-center gap-3">
          <Button onclick={() => builder.finish()}>Try again</Button>
          <Button variant="outline" onclick={() => builder.backup()}>Download draft</Button>
        </div>
      {/if}
    </div>
  {:else}
    <label class="flex w-full max-w-md flex-col gap-2"
      >Companion type
      <select
        bind:value={templateId}
        disabled={starting}
        class="rounded-md border-gray-300 focus:border-purple-500 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-900"
      >
        <option value="" disabled>Choose a companion type</option>
        {#each data.companions as calling (calling.id)}
          <option value={calling.id}
            >{calling.name === 'Companion' ? 'Animal companion' : calling.name}</option
          >
        {/each}
      </select>
    </label>
    {#if template}
      <CompanionBuilder
        {template}
        enhancements={data.enhancements}
        busy={starting}
        oncomplete={create}
      />
    {/if}
  {/if}
  <Button variant="link" href={resolve('/character')}>Back to characters</Button>
</main>
