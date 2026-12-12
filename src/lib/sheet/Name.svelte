<script lang="ts">
  import Icon from '$lib/ui/icon.svelte';
  import { onDestroy } from 'svelte';
  interface Props {
    name: string;
    pronouns: string;
    avatar?: string;
    onportrait?: () => void;
    portraitPrompt?: () => string | undefined;
  }

  let {
    name = $bindable(),
    pronouns = $bindable(),
    avatar,
    onportrait,
    portraitPrompt,
  }: Props = $props();
  let failedAvatar = $state('');
  let copied = $state(false);
  let copyError = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let copySequence = 0;
  async function clickPortrait(event: MouseEvent) {
    if (!event.shiftKey || !portraitPrompt) {
      onportrait?.();
      return;
    }
    event.preventDefault();
    const prompt = portraitPrompt();
    if (!prompt) return;
    const request = ++copySequence;
    clearTimeout(timer);
    copied = false;
    copyError = '';
    try {
      await navigator.clipboard.writeText(prompt);
      if (disposed || request !== copySequence) return;
      copied = true;
    } catch {
      if (disposed || request !== copySequence) return;
      copyError = 'Could not copy the image prompt.';
    }
    timer = setTimeout(() => {
      copied = false;
      copyError = '';
    }, 1500);
  }
  onDestroy(() => {
    disposed = true;
    copySequence++;
    clearTimeout(timer);
  });
</script>

<div
  class="@container relative md:mr-12 lg:col-span-2 flex-1 bg-white dark:bg-gray-900 p-0 shadow-xl dark:shadow-purple-400/20 ring-1 ring-gray-900/5 rounded-lg flex flex-row items-stretch min-w-0"
>
  {#if onportrait}
    <button
      type="button"
      aria-label="Edit character portrait"
      title="Edit character portrait"
      onclick={clickPortrait}
      class={[
        'relative m-2 size-16 shrink-0 self-center overflow-hidden rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200 focus-visible:outline-2 focus-visible:outline-purple-500',
        (!avatar || avatar === failedAvatar) &&
          'transition-colors hover:bg-purple-200 dark:hover:bg-purple-800',
      ]}
    >
      {#if avatar && avatar !== failedAvatar}
        <img
          src={avatar}
          alt={`Portrait of ${name || 'this character'}`}
          referrerpolicy="no-referrer"
          class="size-full object-cover"
          onerror={() => {
            failedAvatar = avatar ?? '';
          }}
        />
      {:else}<Icon icon="logo-leaf" class="size-8" />{/if}
      {#if copied}<span
          class="pointer-events-none absolute inset-0 flex items-center justify-center bg-purple-800/90 text-white"
          aria-hidden="true"><Icon icon="check" class="size-8" /></span
        >
      {:else if copyError}<span
          class="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-800/90 text-3xl text-white"
          aria-hidden="true">!</span
        >{/if}
    </button>
    <span class="sr-only" role="status">{copied ? 'Image prompt copied.' : copyError}</span>
  {/if}
  <div class="flex min-w-0 flex-1 flex-wrap @md:flex-nowrap">
    <div class="min-w-0 flex-1 basis-full @md:basis-auto">
      <input
        type="text"
        class="w-full border-0 dark:bg-gray-900 placeholder-shown:bg-gray-100 dark:placeholder-shown:bg-black focus:border-purple-600 focus:ring-0 font-title text-3xl rounded-tr-lg @md:rounded-tr-none px-3 py-1 @md:p-4 h-full"
        placeholder="Name"
        bind:value={name}
      />
    </div>
    <div class="w-full @md:w-1/4 @md:min-w-28">
      <input
        type="text"
        class="border-0 w-full dark:bg-gray-900 placeholder-shown:bg-gray-100 dark:placeholder-shown:bg-black focus:border-purple-600 focus:ring-0 font-title text-2xl px-3 py-1 @md:p-4 rounded-br-lg @md:rounded-tr-lg h-full"
        placeholder="Pronouns"
        bind:value={pronouns}
      />
    </div>
  </div>
</div>
