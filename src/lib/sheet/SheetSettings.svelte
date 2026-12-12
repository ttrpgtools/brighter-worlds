<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { beyond20 } from '$lib/bridge/beyond20';
  import InputDialog from '$lib/InputDialog.svelte';
  import Toggle from '$lib/ui/toggle.svelte';
  import type { SheetSettings } from '$lib/types';
  const DISCORD_API_BASE = 'https://discord.com/api/webhooks/';

  let dialog: InputDialog<SheetSettings> | undefined = $state();
  interface Props {
    allowBeyond20?: boolean;
    settings?: SheetSettings;
    title?: string;
  }
  const DEF = { rollToBridge: true, rollToDiscord: false, discordWebhook: '' };
  let shareBeyond20 = $state(false);
  let { allowBeyond20 = false, settings = $bindable(), title = 'Sheet Settings' }: Props = $props();
  let showDelete = false;
  let form = $state({
    ...(settings ?? DEF),
  });
  let valid = $derived(!form.rollToDiscord || form.discordWebhook?.startsWith(DISCORD_API_BASE));

  async function formResults() {
    const item = await dialog?.open();
    return item;
  }

  export async function open() {
    shareBeyond20 = $beyond20.enabled;
    form = { ...(settings ?? DEF) };
    const item = await formResults();
    if (item != null) {
      settings = item;
      if (allowBeyond20 && $beyond20.standalone) beyond20.setEnabled(shareBeyond20);
    }
  }
</script>

<InputDialog {title} {showDelete} dice={[]} bind:this={dialog} {form} {valid}>
  <form class="text-center flex flex-col gap-3">
    <div class="flex gap-3 items-center">
      <Toggle bind:value={form.rollToBridge} /><span>Broadcast between browser tabs</span>
    </div>
    <p class="text-sm text-gray-600 dark:text-gray-400">
      Shares events with Brighter Worlds tabs on this site. Discord sharing is configured
      separately.
    </p>
    {#if allowBeyond20 && $beyond20.standalone}
      <div class="flex gap-3 items-center">
        <Toggle bind:value={shareBeyond20} label="Share through Beyond20" />
        <span>Share through Beyond20</span>
      </div>
      <p class="text-sm text-gray-600 dark:text-gray-400">
        Send rolls and manually shared cards from all character and companion sheets in this
        browser.
        {#if $beyond20.available}
          Extension detected. Choose your destination in Beyond20.
        {:else if $beyond20.checking}
          Waiting for Beyond20…
        {:else}
          Beyond20 hasn’t responded in this tab. Check custom domains and site access, or
          <a
            class="underline"
            href={resolve(
              page.route.id === '/account/character/[id]'
                ? '/account/character/[id]'
                : '/character/[id]',
              { id: page.params.id! },
            )}
            target="_blank"
            rel="noopener noreferrer">open this sheet in a new tab</a
          >.
        {/if}
      </p>
    {/if}
    <div class="flex gap-3 items-center">
      <Toggle bind:value={form.rollToDiscord} /><span>Send rolls to Discord</span>
    </div>
    <input
      type="text"
      name="discordWebhook"
      disabled={!form.rollToDiscord}
      placeholder="Discord Webhook"
      bind:value={form.discordWebhook}
      class="rounded-full dark:bg-gray-900 dark:text-white focus:ring-purple-500 focus:border-purple-500 grow disabled:bg-gray-200! dark:disabled:bg-gray-800! disabled:cursor-not-allowed"
    />
  </form>
</InputDialog>
