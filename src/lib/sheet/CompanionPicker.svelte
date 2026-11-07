<script lang="ts">
  import DialogBase from '$lib/DialogBase.svelte';
  import Button from '$lib/ui/button.svelte';
  import { getAccountSession, canReadAccount } from '$lib/data/account-session';
  import { listCompanionOptions, type CompanionOption } from '$lib/data/companion-links';
  import type { Ability } from '$lib/types';
  import { canonical } from '$lib/data/sheet-format/codec';
  import { isSheetCompanionAbility } from '$lib/data/companion-types';
  let {
    characterId,
    owner,
    abilities,
    onsave,
  }: {
    characterId: string;
    owner?: string | null;
    abilities: Ability[];
    onsave: (selection: { abilityId?: string; targetId: string | null }) => Promise<void>;
  } = $props();
  const session = getAccountSession();
  let dialog: DialogBase<undefined> | undefined = $state();
  let options: CompanionOption[] = $state.raw([]);
  let abilityId = $state('');
  let targetId = $state('');
  let loading = $state(false);
  let saving = $state(false);
  let error = $state('');
  let epoch = $state(0);
  let generation = 0;
  let expectedAbilities = '';
  const entries = $derived(
    abilities.filter(
      (ability) =>
        ability.type === 'companion' &&
        (isSheetCompanionAbility(ability) ||
          ability.companionSheetId ||
          ability.unresolvedCompanionId),
    ),
  );
  const current = $derived(entries.find((ability) => ability.id === abilityId));
  const removalOnly = $derived(!!current && !isSheetCompanionAbility(current));
  const accessible = $derived(
    !owner || (canReadAccount(session, owner) && $session.epoch === epoch),
  );
  export async function open(entryId?: string) {
    const seq = ++generation;
    epoch = session.current().epoch;
    expectedAbilities = canonical($state.snapshot(abilities));
    abilityId = entryId ?? entries[0]?.id ?? '';
    targetId = '';
    error = '';
    options = [];
    loading = true;
    void dialog?.open().then(() => {
      generation++;
    });
    try {
      const result = await listCompanionOptions(characterId, owner, session);
      if (seq !== generation) return;
      options = result;
      targetId = current?.companionSheetId ?? '';
    } catch (caught) {
      if (seq === generation)
        error =
          caught instanceof Error ? caught.message : 'The character list could not be loaded.';
    } finally {
      if (seq === generation) loading = false;
    }
  }
  async function save(unlink = false) {
    if (canonical($state.snapshot(abilities)) !== expectedAbilities) {
      error = 'The companion entry changed while the picker was open. Reopen it and try again.';
      return;
    }
    if (
      saving ||
      loading ||
      !accessible ||
      (!unlink && removalOnly) ||
      (!unlink && !options.some((option) => option.id === targetId))
    )
      return;
    saving = true;
    error = '';
    try {
      await onsave({ abilityId: abilityId || undefined, targetId: unlink ? null : targetId });
      dialog?.close();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'The companion link could not be saved.';
    } finally {
      saving = false;
    }
  }
</script>

<DialogBase
  bind:this={dialog}
  title="Choose a companion sheet"
  maxWidth="max-w-lg"
  preventDismiss={saving}
>
  <div class="mt-5 space-y-4">
    <p>
      {owner
        ? 'Choose from animal companions and familiars in this account.'
        : 'Choose from animal companions and familiars stored in this browser.'} The companion keeps its
      own sheet.
    </p>
    {#if error}<p role="alert" class="text-red-700 dark:text-red-300">{error}</p>{/if}
    {#if !accessible}<p role="alert">
        The account changed. Close this picker and sign in to the sheet’s account.
      </p>
    {:else if loading}<p role="status">Loading characters…</p>
    {:else}
      <label class="flex flex-col gap-2"
        >Companion entry
        <select
          value={abilityId}
          disabled={saving || !accessible}
          onchange={(event) => {
            abilityId = event.currentTarget.value;
            targetId = entries.find((entry) => entry.id === abilityId)?.companionSheetId ?? '';
          }}
          class="rounded-md border-gray-300 dark:border-gray-600 dark:bg-gray-900"
        >
          {#each entries as entry (entry.id)}<option value={entry.id}>{entry.name}</option>{/each}
          <option value="">{entries.length ? 'Add another companion' : 'New companion link'}</option
          >
        </select>
      </label>
      {#if removalOnly}<p>
          This ability has no separate character sheet. You can remove its existing link.
        </p>
      {:else}<label class="flex flex-col gap-2"
          >Companion sheet
          <select
            bind:value={targetId}
            disabled={saving || !accessible}
            class="rounded-md border-gray-300 dark:border-gray-600 dark:bg-gray-900"
          >
            <option value="">Choose a companion</option>
            {#each options as option (option.id)}<option value={option.id}
                >{option.name || 'Unnamed character'}{option.calling
                  ? ` — ${option.calling}`
                  : ''}</option
              >{/each}
          </select>
        </label>{/if}
      {#if !options.length && !removalOnly}<p>
          No animal companions or familiars are saved here yet. Create one in {owner
            ? 'this account'
            : 'this browser'}, or copy it here using its storage menu, then reopen the picker.
        </p>{/if}
      {#if current?.companionSheetId}<p class="text-sm text-gray-600 dark:text-gray-300">
          Replacing this link keeps the previous companion in your character library.
        </p>{/if}
    {/if}
  </div>
  {#snippet footer()}
    <div class="mt-4 flex flex-wrap justify-end gap-3">
      {#if current?.companionSheetId || current?.unresolvedCompanionId}<Button
          variant="ghost"
          disabled={saving || loading || !accessible}
          onclick={() => save(true)}>Remove link</Button
        >{/if}
      <Button variant="outline" disabled={saving} onclick={() => dialog?.close()}>Cancel</Button>
      <Button
        disabled={saving ||
          loading ||
          !accessible ||
          removalOnly ||
          !options.some((option) => option.id === targetId)}
        onclick={() => save()}
        >{saving
          ? 'Saving…'
          : current?.companionSheetId
            ? 'Replace link'
            : 'Link companion'}</Button
      >
    </div>
  {/snippet}
</DialogBase>
