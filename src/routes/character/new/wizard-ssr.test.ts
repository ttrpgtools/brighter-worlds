import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import NewCharacterLayout from './+layout.svelte';
import CompanionBuilder from '$lib/sheet/CompanionBuilder.svelte';
import { callingManager } from '$lib/data/calling-manager';
import { enhancementManager } from '$lib/data/table-manager';

it('server-renders the character creation layout without browser navigation', () => {
  const result = render(NewCharacterLayout);
  expect(result.body).toContain('Create a Brighter Worlds Character');
});

it('renders the reusable companion form with native stats and accessible flight input', () => {
  const result = render(CompanionBuilder, {
    props: {
      template: callingManager.getById('calling-witch-familiar')!,
      enhancements: enhancementManager.getById('rt-animal-companion')!,
      oncomplete: () => {},
    },
  });
  expect(result.body).toContain('Create your familiar');
  expect(result.body).toContain('STR d4');
  expect(result.body).toContain('Choose 3 different Perks');
  expect(result.body).toContain('role="switch"');
  expect(result.body).toContain('This creature can fly');
  expect(result.body).toContain('Create companion');
});
