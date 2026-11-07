<script lang="ts">
  import { onMount } from 'svelte';
  import { suggestCharacterName } from '$lib/data/character-names';
  import Button from '$lib/ui/button.svelte';
  let {
    value = $bindable(''),
    callingId,
    label = 'Character name',
  }: {
    value: string;
    callingId: string;
    label?: string;
  } = $props();
  onMount(() => {
    if (!value) value = suggestCharacterName(callingId);
  });
</script>

<div class="w-full max-w-md space-y-2">
  <label class="flex flex-col gap-2"
    >{label}
    <input
      type="text"
      required
      maxlength={512}
      autocomplete="off"
      bind:value
      class="w-full rounded-md border-gray-300 focus:border-purple-500 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-900"
    />
  </label>
  <div
    class="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600 dark:text-gray-300"
  >
    <span>Keep the suggestion or make it your own.</span>
    <Button
      variant="link"
      size="tight"
      class="text-sm"
      onclick={() => (value = suggestCharacterName(callingId, value))}>Suggest another name</Button
    >
  </div>
</div>
