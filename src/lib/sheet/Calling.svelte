<script lang="ts">
  import Card from '$lib/ui/card.svelte';
  import { resolve } from '$app/paths';
  import { sanitizeDescription } from '$lib/util/sanitize-html';
  import { Die } from '$lib/dice';
  import type {
    Ability,
    Calling,
    CallingEnhancements,
    CharacterChoice,
    DieRollSet,
    Entity,
    HasChoices,
  } from '$lib/types';
  import { onEnter } from '$lib/util/handlers';
  import { capitalize } from '$lib/util/string';
  import { toggleHeight } from '$lib/util/toggle-height';
  import CallingAbilityDialog from './CallingAbilityDialog.svelte';
  import CallingDetailDialog from './CallingDetailDialog.svelte';
  import RollSelector from './RollSelector.svelte';
  import Button from '$lib/ui/button.svelte';
  import { isCompanionCalling, isSheetCompanionAbility } from '$lib/data/companion-types';
  import type { Snippet } from 'svelte';

  interface Props {
    calling: Entity;
    abilities: Ability[];
    callingList: Calling[];
    enhancements: CallingEnhancements[];
    companionHref?: ((id: string) => string) | null;
    companionNavigation?: Snippet;
    onroll?: (data: { dice: DieRollSet; name: string }) => void;
    oncompanion?: (abilityId?: string) => void;
  }

  let {
    calling,
    abilities = $bindable(),
    callingList,
    enhancements,
    onroll,
    companionHref,
    companionNavigation,
    oncompanion,
  }: Props = $props();

  let callingDialog: CallingDetailDialog | undefined = $state();
  let abilityDialog: CallingAbilityDialog | undefined = $state();

  let callingData: Calling | undefined = $derived(callingList.find((x) => x.id === calling.id));
  let advancedAbilities: (Ability & HasChoices)[] = $derived(
    (callingData?.abilities ?? []).filter((x) => x.type === 'advanced'),
  );
  let availableAbilities: (Ability & HasChoices)[] = $derived(
    advancedAbilities.filter((x) => !abilities.some((y) => y.id === x.id)),
  );
</script>

{#if callingData != null}
  <CallingDetailDialog calling={callingData} bind:this={callingDialog} />
  <CallingAbilityDialog
    bind:abilities
    bind:this={abilityDialog}
    {availableAbilities}
    {enhancements}
  />
{/if}
<Card class="md:h-100">
  {#snippet header()}
    <div class="flex items-center gap-2 w-full">
      <h3 class="text-xl font-subtitle leading-6">{calling.name}</h3>
      <p class="text-gray-500 relative">(Calling)</p>
      <div class="min-w-0 flex-1 flex items-center justify-end gap-2">
        {#if isCompanionCalling(calling.id)}
          {@render companionNavigation?.()}
        {:else if oncompanion}<Button
            variant="link"
            size="tight"
            class="text-sm"
            onclick={() => oncompanion?.()}>Link companion</Button
          >{/if}
        {#if callingDialog && callingData?.desc}
          <Button
            class="border-0"
            icon="info"
            size="tight"
            iconClass="size-4"
            onclick={() => callingDialog?.open()}
          />
        {/if}
        {#if abilityDialog}
          <Button
            class="border-0"
            icon="plus"
            size="tight"
            iconClass="size-4"
            onclick={() => abilityDialog?.add()}
          />
        {/if}
      </div>
    </div>
  {/snippet}
  <div class="flow-root">
    <ul class="-my-5 divide-y divide-gray-200 dark:divide-gray-600">
      {#if calling.desc}
        <li class="py-3">
          <div class="flex items-center space-x-4 h-6">
            <div class="min-w-0 flex-1 flex gap-4">
              <p class="text-sm font-medium">{calling.desc}</p>
            </div>
          </div>
        </li>
      {/if}
      {#each abilities as ability (ability.id)}
        <li class="py-3">
          <div class="flex items-center space-x-4 h-6">
            <div class="min-w-0 flex-1 flex gap-4">
              <button
                type="button"
                class="truncate select-text text-sm font-medium cursor-pointer"
                title={ability.name}
                onclick={() => abilityDialog?.edit(ability.id)}
                onkeydown={onEnter(() => abilityDialog?.edit(ability.id))}>{ability.name}</button
              >
            </div>
            <div class="flex gap-2 items-center">
              <span
                class="inline-flex items-center rounded-full dark:bg-purple-100 px-2.5 py-0.5 text-xs font-medium dark:text-purple-800 bg-purple-800 text-purple-100"
                >{capitalize(
                  ability.type === 'enhance' || ability.type === 'companion'
                    ? (ability.details ?? '')
                    : ability.type,
                )}</span
              >
              {#if ability.damage}<RollSelector
                  label={ability.name}
                  die={ability.damage}
                  direction={-1}
                  onroll={(x) => onroll?.(x)}
                  >{#snippet children({ cprops, damage })}
                    <button
                      {...cprops}
                      type="button"
                      class="inline-flex items-center text-sm font-medium leading-5"
                      ><Die which={damage} /></button
                    >
                  {/snippet}
                </RollSelector>{/if}
            </div>
          </div>
          {#if ability.companionSheetId && companionHref !== null}
            <Button
              variant="link"
              size="tight"
              class="text-sm text-purple-700 underline dark:text-purple-300"
              href={companionHref
                ? companionHref(ability.companionSheetId)
                : resolve('/character/[id]', { id: ability.companionSheetId })}
              >Open companion sheet</Button
            >
          {:else if ability.unresolvedCompanionId}
            <p class="text-sm text-amber-700 dark:text-amber-300">
              Companion sheet was not included in this backup.
            </p>
          {/if}
          {#if ability.type === 'companion' && oncompanion && (isSheetCompanionAbility(ability) || ability.companionSheetId || ability.unresolvedCompanionId)}
            <Button
              variant="link"
              size="tight"
              class="ml-2 text-sm"
              onclick={() => oncompanion?.(ability.id)}
            >
              {!isSheetCompanionAbility(ability)
                ? 'Remove sheet link'
                : ability.companionSheetId
                  ? 'Change companion'
                  : 'Choose companion sheet'}
            </Button>
          {/if}
          {#if ability.desc}<p
              use:toggleHeight
              class="text-sm text-gray-600 dark:text-gray-400 overflow-hidden"
            >
              {@html sanitizeDescription(ability.desc)}
            </p>{/if}
        </li>
      {:else}
        <li class="py-3 italic text-gray-600 dark:text-gray-400">No abilities found... odd.</li>
      {/each}
    </ul>
  </div>
</Card>
