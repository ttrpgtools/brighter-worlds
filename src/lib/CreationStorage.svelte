<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { getAccountSession } from '$lib/data/account-session';
  import { creationStorageMode, type CreationStorage } from '$lib/data/creation-options';
  import Toggle from '$lib/ui/toggle.svelte';
  let {
    value = $bindable('auto'),
    disabled = false,
  }: { value?: CreationStorage; disabled?: boolean } = $props();
  const session = getAccountSession();
  const mode = $derived(creationStorageMode(value, page.url.searchParams, $session.account));
  onMount(() => {
    void session.refresh();
  });
</script>

<div class="mb-6 w-full max-w-prose space-y-2 text-center text-gray-600 dark:text-gray-300">
  {#if $session.account?.allowed && $session.account.user}
    <div class="flex flex-wrap items-center justify-center gap-3">
      <span>This browser</span>
      <Toggle
        label="Save to your account"
        {disabled}
        bind:value={() => mode === 'account', (online) => (value = online ? 'account' : 'local')}
      />
      <span>Your account</span>
    </div>
    <p class="text-sm">
      {mode === 'account'
        ? 'Your character will save to your account.'
        : 'Your character will stay in this browser. You can save it online later.'}
    </p>
  {:else if mode === 'account'}
    <p>Account storage is selected. Sign in with storage access to continue.</p>
    <a class="underline text-purple-700 dark:text-purple-300" href={resolve('/auth/login')}
      >Sign in to ttrpg.tools</a
    >
    <button type="button" {disabled} class="ml-3 underline" onclick={() => (value = 'local')}
      >Use this browser</button
    >
  {:else}
    <p>This character will be stored in this browser.</p>
    {#if !$session.account?.user}
      <a class="underline text-purple-700 dark:text-purple-300" href={resolve('/auth/login')}
        >Sign in to a ttrpg.tools account to save it online.</a
      >
    {:else}<p class="text-sm">
        Account storage is currently unavailable. You can save online later.
      </p>{/if}
  {/if}
</div>
