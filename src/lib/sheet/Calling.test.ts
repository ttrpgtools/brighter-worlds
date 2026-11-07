import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import Calling from './Calling.svelte';
import { DEMON_ABILITY_ID } from '$lib/data/companion-types';
it('renders a schema-valid companion link whose optional label and description are absent', () => {
  const result = render(Calling, {
    props: {
      calling: { id: 'calling-witch', name: 'Witch' },
      abilities: [{ id: 'bond', type: 'companion', name: 'Pip', companionSheetId: 'pip' }],
      callingList: [],
      enhancements: [],
      oncompanion: () => {},
    },
  });
  expect(result.body).toContain('/character/pip');
  expect(result.body).toContain('Open companion sheet');
  expect(result.body).toContain('Change companion');
});
it('shows no companion-sheet action for a Sorcerer’s named demon', () => {
  const result = render(Calling, {
    props: {
      calling: { id: 'calling-demonic-sorcerer', name: 'Demonic Sorcerer' },
      abilities: [
        { id: DEMON_ABILITY_ID, type: 'companion', name: 'My named demon', details: 'Demon' },
      ],
      callingList: [],
      enhancements: [],
      oncompanion: () => {},
    },
  });
  expect(result.body).toContain('My named demon');
  expect(result.body).not.toContain('Choose companion sheet');
});
it('does not offer a new companion link from a companion’s own sheet', () => {
  const result = render(Calling, {
    props: {
      calling: { id: 'calling-animal', name: 'Companion' },
      abilities: [],
      callingList: [],
      enhancements: [],
      oncompanion: () => {},
    },
  });
  expect(result.body).not.toContain('Link companion');
});
