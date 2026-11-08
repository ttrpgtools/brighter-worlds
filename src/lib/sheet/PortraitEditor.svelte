<script lang="ts">
  import InputDialog from '$lib/InputDialog.svelte';
  import ImageField from '$lib/ImageField.svelte';
  import { imageUrlError } from '$lib/data/images';
  let { owner }: { owner?: string | null } = $props();
  let dialog: InputDialog<{ image: string | Blob }> | undefined = $state();
  let form = $state<{ image: string | Blob }>({ image: '' });
  let uploading = $state(false);
  const validation = $derived(
    typeof form.image === 'string' ? imageUrlError(form.image) : 'Use an image URL.',
  );
  export async function edit(value: string) {
    uploading = false;
    form = { image: value };
    const result = await dialog?.open();
    return result && typeof result.image === 'string' && !uploading && !imageUrlError(result.image)
      ? result.image.trim()
        ? new URL(result.image.trim()).href
        : ''
      : undefined;
  }
</script>

<InputDialog
  bind:this={dialog}
  {form}
  title="Character portrait"
  okBtnLabel="Save portrait"
  valid={!validation && !uploading}
>
  <div class="space-y-4">
    {#key form}
      <ImageField
        bind:value={form.image}
        bind:uploading
        label="Portrait URL (optional)"
        invalid={!!validation}
        {owner}
        target={form}
      />
    {/key}
    {#if typeof form.image === 'string' && form.image.trim() && !validation}
      <img
        src={form.image.trim()}
        alt="Portrait preview"
        referrerpolicy="no-referrer"
        class="mx-auto size-32 rounded-full object-cover"
      />
    {/if}
    {#if validation}<p class="text-sm text-red-700 dark:text-red-300" role="alert">
        {validation}
      </p>{/if}
    <p class="text-sm text-gray-600 dark:text-gray-400">
      Paste an image URL or upload one when signed in. Clear the URL to remove the portrait from
      this sheet.
    </p>
  </div>
</InputDialog>
