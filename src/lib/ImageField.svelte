<script lang="ts">
  import { onMount } from 'svelte';
  import Button from '$lib/ui/button.svelte';
  import { createAccountSession, getAccountSession } from '$lib/data/account-session';
  import { uploadImage } from '$lib/data/image-upload';
  import { IMAGE_ACCEPT, imageFileError, imageSelection } from '$lib/data/images';
  let {
    value = $bindable(),
    uploading = $bindable(false),
    label = 'Image URL (optional)',
    invalid = false,
    disabled = false,
    owner,
    target,
    onchange,
  }: {
    value?: string | Blob;
    uploading?: boolean;
    label?: string;
    invalid?: boolean;
    disabled?: boolean;
    owner?: string | null;
    target?: unknown;
    onchange?: () => void;
  } = $props();
  const session = getAccountSession() ?? createAccountSession();
  const canUpload = $derived(
    !!$session.account?.allowed &&
      !!$session.account.user &&
      $session.account.storageConfigured &&
      (!owner || owner === $session.account.user.id),
  );
  let selected = $state<File>();
  let error = $state('');
  let disposed = false;
  let fileInput: HTMLInputElement | undefined = $state();
  let dragging = $state(false);
  let dragDepth = 0;
  function select(files: ArrayLike<File> | null) {
    if (disabled || uploading || !canUpload) return;
    const selection = imageSelection(files);
    selected = selection.file;
    error = selection.error;
  }
  function drop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    dragDepth = 0;
    select(event.dataTransfer?.files ?? null);
  }
  async function upload() {
    if (!selected || uploading || !canUpload || disabled) return;
    const destination = target;
    const startValue = value;
    const file = selected;
    uploading = true;
    error = '';
    try {
      const image = await uploadImage(file, session, owner);
      if (disposed || target !== destination || value !== startValue) return;
      value = image.url;
      selected = undefined;
      if (fileInput) fileInput.value = '';
      onchange?.();
    } catch (cause) {
      if (!disposed && target === destination)
        error = cause instanceof Error ? cause.message : 'The image could not be uploaded.';
    } finally {
      if (!disposed) uploading = false;
    }
  }
  onMount(() => {
    void session.refresh();
    return () => {
      disposed = true;
    };
  });
</script>

<div class="space-y-2">
  {#if typeof value === 'string' || value === undefined}
    <label class="flex flex-col gap-1"
      >{label}
      <input
        type="text"
        bind:value
        disabled={disabled || uploading}
        aria-invalid={invalid}
        class="w-full rounded-full dark:bg-gray-900 dark:text-white focus:ring-purple-500 focus:border-purple-500"
        oninput={() => {
          error = '';
          onchange?.();
        }}
      />
    </label>
  {:else}
    <div class="flex items-center gap-2">
      <span>Saved image</span><Button
        size="sm"
        variant="ghost"
        disabled={disabled || uploading}
        onclick={() => {
          value = '';
          onchange?.();
        }}>Remove image</Button
      >
    </div>
  {/if}
  {#if canUpload}
    <button
      type="button"
      class={[
        'flex min-h-20 w-full flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-purple-500 disabled:cursor-not-allowed disabled:opacity-50',
        dragging
          ? 'border-purple-500 bg-purple-100 dark:bg-purple-900'
          : 'border-gray-300 hover:border-purple-400 hover:bg-purple-50 dark:border-gray-600 dark:hover:border-purple-500 dark:hover:bg-purple-950',
      ]}
      disabled={disabled || uploading}
      onclick={() => fileInput?.click()}
      ondragenter={(event) => {
        event.preventDefault();
        if (!disabled && !uploading) {
          dragDepth++;
          dragging = true;
        }
      }}
      ondragover={(event) => {
        event.preventDefault();
        if (event.dataTransfer)
          event.dataTransfer.dropEffect = disabled || uploading ? 'none' : 'copy';
      }}
      ondragleave={(event) => {
        event.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) dragging = false;
      }}
      ondrop={drop}
      ><span class="font-medium text-primary-500">Choose image</span><span
        class="text-gray-600 dark:text-gray-400">or drop here</span
      ></button
    >
    <input
      bind:this={fileInput}
      type="file"
      accept={IMAGE_ACCEPT}
      class="hidden"
      aria-label="Choose an image to upload"
      disabled={disabled || uploading}
      onchange={(event) => {
        select(event.currentTarget.files);
      }}
    />
    {#if selected}<div class="flex flex-wrap items-center gap-2">
        <span class="min-w-0 max-w-48 truncate text-sm" title={selected.name}>{selected.name}</span
        ><Button
          size="sm"
          disabled={disabled || uploading || !!imageFileError(selected)}
          onclick={upload}>{uploading ? 'Uploading…' : 'Upload image'}</Button
        >
      </div>{/if}
    <p class="text-xs text-gray-600 dark:text-gray-400">
      Uploads are publicly accessible by URL and cropped to a square up to 512×512. Use an external
      URL to keep the original shape and resolution.
    </p>
  {/if}
  {#if error}<p class="text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>{/if}
</div>
