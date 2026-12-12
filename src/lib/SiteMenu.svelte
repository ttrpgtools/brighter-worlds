<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import Icon from '$lib/ui/icon.svelte';
  import AccountAvatar from '$lib/AccountAvatar.svelte';
  import { getAccountSession } from '$lib/data/account-session';
  import { onMount, type Snippet } from 'svelte';
  import { getSettings } from '$lib/data/settings';
  import MenuAction from './MenuAction.svelte';

  const session = getAccountSession();
  let account = $derived($session.account);
  let unavailable = $derived(!$session.account && !!$session.epoch);
  let logoutForm: HTMLFormElement | undefined;
  const itemClass =
    'flex w-full items-center gap-2 rounded-md px-3 py-2 text-gray-900 dark:text-white data-highlighted:bg-purple-500 data-highlighted:text-white';
  let {
    label,
    message,
    phase = 'local',
    children,
  }: {
    label?: string;
    message?: string;
    phase?: string;
    children?: Snippet;
  } = $props();
  const attention = $derived(['error', 'conflict', 'missing', 'signed-out'].includes(phase));
  const menuTitle = $derived(
    [account?.user ? `Menu for ${account.user.displayName}` : 'Menu', label, message]
      .filter(Boolean)
      .join(' · '),
  );

  const settings = getSettings();

  let darkMode = $state(false);

  onMount(() => {
    darkMode = document.documentElement.classList.contains('dark');
  });

  function toggleMode() {
    darkMode = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', darkMode);
    window.localStorage.setItem('dark-mode', darkMode ? 'dark' : 'light');
  }

  function toggleDesktop() {
    $settings.desktopMode = !$settings.desktopMode;
  }
  const refresh = () => session.refresh();
  // A client refresh also works on prerendered reference pages without embedding a profile in HTML.
  afterNavigate(() => {
    void refresh();
  });
</script>

<svelte:window
  onfocus={() => {
    void refresh();
  }}
/>

<form bind:this={logoutForm} method="POST" action={resolve('/auth/logout')} hidden></form>
<DropdownMenu.Root
  onOpenChange={(open) => {
    if (open) void refresh();
  }}
>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <button
        {...props}
        type="button"
        aria-label={menuTitle}
        title={menuTitle}
        class="relative right-[var(--scrollbar-width,0px)] inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-purple-300 shadow-lg hover:bg-purple-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 dark:bg-purple-700 dark:shadow-purple-400/20 dark:hover:bg-purple-800"
      >
        {#if account?.user}
          <AccountAvatar user={account.user} />
        {:else}
          <Icon icon="user" class="size-4" />
        {/if}
        {#if phase !== 'local'}<span
            aria-hidden="true"
            class={[
              'absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white dark:border-gray-800',
              attention ? 'bg-amber-500' : phase === 'saved' ? 'bg-emerald-500' : 'bg-purple-400',
              phase === 'saving' && 'animate-pulse',
            ]}
          ></span>{/if}
      </button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      align="end"
      sideOffset={8}
      class="z-50 max-h-[calc(100dvh-4rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl bg-white p-1 text-gray-900 shadow-xl ring-1 ring-purple-500/10 dark:bg-gray-900 dark:text-white"
    >
      {#if label}
        <div class="border-b border-purple-100 pb-1 dark:border-purple-900">
          <div class="px-3 py-2">
            <p class="font-subtitle text-xl">{label}</p>
            {#if message}<p role="status" class="text-sm text-gray-600 dark:text-gray-300">
                {message}
              </p>{/if}
          </div>
          {@render children?.()}
        </div>
      {/if}
      <div class="border-b border-purple-100 py-1 dark:border-purple-900">
        <MenuAction
          icon={darkMode ? 'sun' : 'moon'}
          label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
          action={toggleMode}
        />
        <MenuAction
          icon={$settings.desktopMode ? 'mobile' : 'desktop'}
          label={`Switch to ${$settings.desktopMode ? 'mobile' : 'desktop'} mode`}
          action={toggleDesktop}
        />
      </div>
      {#if account?.user}
        <p class="break-words px-3 py-2 font-subtitle text-xl">
          {account.user.displayName}
        </p>
        <DropdownMenu.Item class={itemClass} textValue="Your characters">
          {#snippet child({ props })}<a {...props} href={resolve('/character')}>Your characters</a
            >{/snippet}
        </DropdownMenu.Item>

        <DropdownMenu.Item class={itemClass} textValue="Manage shared profile">
          {#snippet child({ props })}<a
              {...props}
              href={account?.accountUrl}
              rel="external"
              data-sveltekit-reload>Manage shared profile</a
            >{/snippet}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          class={itemClass}
          textValue="Sign out"
          onSelect={() => logoutForm?.requestSubmit()}>Sign out</DropdownMenu.Item
        >
      {:else if unavailable || account?.state === 'unavailable' || account?.state === 'unconfigured'}
        <p class="px-3 py-2" role="status">Account services are currently unavailable.</p>
      {:else if account}
        <DropdownMenu.Item class={itemClass} textValue="Sign in">
          {#snippet child({ props })}<a
              {...props}
              href={resolve('/auth/login')}
              data-sveltekit-reload>Sign in</a
            >{/snippet}
        </DropdownMenu.Item>
        <DropdownMenu.Item class={itemClass} textValue="Create an account">
          {#snippet child({ props })}<a
              {...props}
              href={resolve('/auth/signup')}
              data-sveltekit-reload>Create an account</a
            >{/snippet}
        </DropdownMenu.Item>
      {:else}
        <p class="px-3 py-2" role="status">Checking sign-in…</p>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
