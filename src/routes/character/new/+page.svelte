<script lang="ts">
  import type { Calling } from '$lib/types';
  import MenuLink from '$lib/MenuLink.svelte';
  import CallingSummary from './CallingSummary.svelte';
  import { STEP, getWizard } from './wizard.svelte';
  import type { PageData } from './$types';
  import HomeLink from '$lib/HomeLink.svelte';
  import { track } from '$lib/util/track';
  import { page } from '$app/state';
  import { getAccountSession } from '$lib/data/account-session';
  import { browser } from '$app/environment';
  import CreationStorage from '$lib/CreationStorage.svelte';
  import {
    resolveCreationStorage,
    isEmbeddedCreation,
    type CreationStorage as StorageChoice,
  } from '$lib/data/creation-options';
  import { resolve } from '$app/paths';
  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  const [wizard, builder] = getWizard();
  const session = getAccountSession();
  let storageChoice: StorageChoice = $state('auto');
  const storagePreference = $derived(
    storageChoice !== 'auto' ? storageChoice : page.url.searchParams.get('storage'),
  );
  function companionURL(template: string) {
    const params = new URLSearchParams({ template });
    if (storagePreference === 'local' || storagePreference === 'account')
      params.set('storage', storagePreference);
    return `${resolve('/character/companion/new')}?${params}`;
  }
  let starting = $state(false);
  let error = $state('');

  if (wizard.current !== STEP.CALLING) {
    wizard.send('reset');
  }

  async function startWizard(calling: Calling) {
    if (starting) return;
    starting = true;
    error = '';
    try {
      if (!builder.world) {
        const destination = await resolveCreationStorage(
          storageChoice,
          page.url.searchParams,
          session,
        );
        const embedded = isEmbeddedCreation(
          page.url.searchParams,
          browser && window.parent !== window,
        );
        builder.configure(destination.storage, destination.owner, embedded);
      }
      track(`start wizard: ${calling.name}`);
      wizard.send('setCalling', calling, data.spells, data.rituals);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'The character could not be started.';
    } finally {
      starting = false;
    }
  }
</script>

{#if !builder.world}<HomeLink />{/if}
<div class="max-w-prose text-center mb-4 text-2xl font-subtitle">
  Find your Calling adventurer! What drives you forward?
</div>
<div class="max-w-prose text-left mb-6 text-md">
  All characters are generalists. Everyone can swing a sword, sneak around, or cast a spell (given
  access to a Grimoire). These Callings define the things that put you ahead of the pack, give you
  an extra edge or let you break the rules.
</div>
{#if !builder.world}<CreationStorage bind:value={storageChoice} disabled={starting} />{/if}
{#if error}<p role="alert" class="mb-4 text-red-700 dark:text-red-300">{error}</p>{/if}
<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6 max-w-7xl">
  {#each data.list as calling (calling.id)}
    <CallingSummary
      {calling}
      onclick={() => startWizard(calling)}
      disabled={starting}
      companionHref={builder.world
        ? undefined
        : calling.id === 'calling-animals-companion'
          ? companionURL('calling-animal')
          : calling.id === 'calling-witch'
            ? companionURL('calling-witch-familiar')
            : undefined}
    />
  {/each}
</div>
{#if !builder.world}<MenuLink href="/" icon="logo-leaf">Home</MenuLink>{/if}
