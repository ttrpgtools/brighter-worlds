<script lang="ts">
  import { STEP, getWizard, guardWizardStep } from '../wizard.svelte';
  import Button from '$lib/ui/button.svelte';
  import CompanionBuilder from '$lib/sheet/CompanionBuilder.svelte';
  import type { PageData } from './$types';

  const [wizard, builder] = getWizard();
  let { data }: { data: PageData } = $props();
  guardWizardStep(wizard, STEP.COMPANION);
  let template = $derived(
    data.companions.find((calling) =>
      builder.sheet.choices?.some(
        (choice) => choice.choose === 'linked' && choice.id === calling.id,
      ),
    ),
  );
  let extraPerks = $derived(
    builder.sheet.choices?.filter((choice) => choice.choose === 'enhancement' && choice.linked)
      .length ?? 0,
  );
</script>

<div class="flex w-full max-w-prose flex-col items-center gap-6">
  {#if template && data.enhancements}
    <Button variant="link" size="sm" onclick={() => wizard.send('deferCompanion', template)}>
      Don’t create a companion now
    </Button>
    <CompanionBuilder
      {template}
      enhancements={data.enhancements}
      {extraPerks}
      submitLabel="Next"
      oncomplete={(name, perks, flies) => wizard.send('setCompanion', template, name, perks, flies)}
    />
  {/if}
</div>
