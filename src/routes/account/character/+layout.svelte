<script lang="ts">
  import { createSheetCache, getList } from '$lib/data/sheet-manager';
  let { children }: { children?: import('svelte').Snippet } = $props();
  getList();
  createSheetCache();
</script>

{@render children?.()}
