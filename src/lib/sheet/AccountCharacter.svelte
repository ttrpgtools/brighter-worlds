<script lang="ts">
  import { onMount } from 'svelte';
  import { AnkhEmbedAuth } from '@ttrpg-tools/sheet-bridge/ankh-auth';
  import { provideAccountSession } from '$lib/data/account-session';
  import { ACCOUNT_APP_ID } from '$lib/data/sheet-format/types';
  import type { ParallaxSession } from '$lib/bridge/parallax';
  import type { ComponentProps } from 'svelte';
  import CharacterSheet from './CharacterSheet.svelte';
  let {
    data,
    parallax,
  }: { data: ComponentProps<typeof CharacterSheet>['data']; parallax: ParallaxSession } = $props();
  let auth: AnkhEmbedAuth;
  let owner = $state<string | null>(null);
  let error = $state('');
  const accountFetch: typeof fetch = (input, init) => {
    if (!auth.authenticated) return Promise.resolve(new Response(null, { status: 401 }));
    return auth.authenticatedFetch(input, init);
  };
  const session = provideAccountSession(accountFetch);
  onMount(() => {
    const sessionId = crypto.randomUUID();
    auth = new AnkhEmbedAuth({
      appId: ACCOUNT_APP_ID,
      sessionId,
      consumerId: sessionId,
      onChange(id) {
        owner = id;
        error = '';
        if (id)
          void session.refresh().then(() => {
            if (owner === id && session.current().account?.user?.id !== id)
              error = 'Account access could not be verified. Please sign in again.';
          });
      },
      onError(message) {
        error = message;
      },
    });
    return () => auth.dispose();
  });
</script>

{#if owner && $session.account?.allowed && $session.account.user?.id === owner}
  {#key owner}<CharacterSheet data={{ ...data, owner, parallax }} />{/key}
{:else}
  <div class="mx-auto max-w-md space-y-4 p-6">
    <h1 class="font-title text-3xl">Brighter Worlds</h1>
    <p>Sign in to open this linked character. Changes are saved to your Brighter Worlds account.</p>
    <button
      type="button"
      class="btn"
      onclick={() => {
        error = auth.startSignIn() ? '' : 'Allow pop-ups to sign in.';
      }}>Sign in to Brighter Worlds</button
    >
    {#if error}<p role="alert">{error}</p>{:else if owner}<p role="status">
        Checking account access…
      </p>{/if}
  </div>
{/if}
