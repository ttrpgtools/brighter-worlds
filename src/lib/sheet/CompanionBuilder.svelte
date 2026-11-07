<script lang="ts">
  import type { Calling, CallingEnhancements, CallingEnhancement } from '$lib/types';
  import { buildCompanion } from '$lib/data/character-creation';
  import GroupInputs from '$lib/GroupInputs.svelte';
  import Button from '$lib/ui/button.svelte';
  import SuggestedName from './SuggestedName.svelte';
  import Toggle from '$lib/ui/toggle.svelte';
  import { setFlyingPerk } from '$lib/data/character-creation';

  let {
    template,
    enhancements,
    extraPerks = 0,
    busy = false,
    submitLabel = 'Create companion',
    oncomplete,
  }: {
    template: Calling;
    enhancements: CallingEnhancements;
    extraPerks?: number;
    busy?: boolean;
    submitLabel?: string;
    oncomplete: (name: string, perks: string[], flies: boolean) => void;
  } = $props();
  let name = $state('');
  let selected: CallingEnhancement[] = $state([]);
  let flies = $derived(selected.some((perk) => perk.name === 'Flying'));
  let count = $derived(
    (template.choices?.filter((choice) => choice.choose === 'enhancement').length ?? 0) +
      extraPerks,
  );
  let preview = $derived.by(() => {
    try {
      return buildCompanion(
        $state.snapshot(template),
        name,
        selected.map((perk) => perk.name),
        flies,
        extraPerks,
      );
    } catch {
      return;
    }
  });
</script>

<form
  class="w-full max-w-prose"
  onsubmit={(event) => {
    event.preventDefault();
    if (preview && !busy)
      oncomplete(
        name,
        selected.map((perk) => perk.name),
        flies,
      );
  }}
>
  <fieldset disabled={busy} class="flex w-full flex-col items-center gap-6">
    <legend class="mb-6 w-full text-center font-subtitle text-2xl"
      >Create your {template.name.toLowerCase()}</legend
    >
    <p class="max-w-md text-center">
      Start with {template.grit} Grit, STR d{template.attrs?.str}, DEX d{template.attrs?.dex}
      and WIL d{template.attrs?.wil}. Choose {count} different Perks to shape this creature.
    </p>
    <SuggestedName bind:value={name} callingId={template.id} label="Companion name" />
    <div class="flex items-center gap-3">
      <Toggle
        label="This creature can fly"
        disabled={busy}
        bind:value={
          () => flies,
          (enabled) => (selected = setFlyingPerk(selected, enhancements.options, enabled))
        }
      />
      <span>This creature can fly</span>
    </div>
    {#if flies && selected.length <= count}<p class="text-sm text-gray-600 dark:text-gray-300">
        Flying is selected as one of your {count} Perks.
      </p>{/if}
    {#if selected.length > count}<p role="status" class="text-amber-700 dark:text-amber-300">
        Flying uses one of your {count} Perk slots. Deselect {selected.length - count} other {selected.length -
          count ===
        1
          ? 'Perk'
          : 'Perks'} to continue.
      </p>{/if}
    <GroupInputs
      options={enhancements.options.map((option) => ({ ...option, type: 'perk' }))}
      max={count}
      bind:selected
    >
      {#snippet children({ opt })}{opt.desc}{/snippet}
    </GroupInputs>
    {#if preview}
      <div class="w-full max-w-md space-y-2 rounded-lg border border-purple-400 p-4">
        <p>
          <strong>{name}</strong>: STR d{preview.str?.max}, DEX d{preview.dex?.max}, WIL d{preview
            .wil?.max}, {preview.grit?.max} Grit.
        </p>
        {#each preview.equipment ?? [] as item (item.id)}
          <p>
            {item.name}{#if item.damage}: d{item.damage}{/if}{#if item.armor}: {item.armor} Armor{/if}
          </p>
        {/each}
        <p class="text-sm">
          Unusual senses, skills, and attack effects are recorded as Perks for you to describe with
          the GM.
        </p>
      </div>
    {/if}
    <Button type="submit" disabled={!preview || busy}>{submitLabel}</Button>
  </fieldset>
</form>
