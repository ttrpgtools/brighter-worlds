import { expect, it } from 'vitest';
import { characterImagePrompt } from './portrait-prompt';
import { newCharacter } from './account-creation';
import { imageSelection } from './images';

it('emphasizes a Bag of Bones skeleton and uses the first damaging item plus armor', () => {
  const character = newCharacter({
    name: 'Rattle',
    pronouns: 'they/them',
    calling: { id: 'calling-bag-bones', name: 'Bag of Bones' },
    equipment: [
      { id: 'snacks', name: 'Snacks' },
      { id: 'knife', name: 'Rusty knife', desc: 'A crooked, notched blade', damage: [4, 6] },
      { id: 'axe', name: 'Spare axe', damage: 8 },
      { id: 'coat', name: 'Patchwork coat', armor: 1 },
      { id: 'shield', name: 'Pot-lid shield', armor: 1 },
      { id: 'cloth', name: 'Spare cloth', armor: 0 },
    ],
    notes: 'Private campaign secret',
    settings: { discordWebhook: 'private-webhook', rollToBridge: false, rollToDiscord: false },
  });
  const prompt = characterImagePrompt(character);
  expect(prompt).toMatch(/^Create an image of Rattle, a Bag of Bones/);
  expect(prompt).toContain('Pronouns: they/them.');
  expect(prompt).toContain('animated skeleton');
  expect(prompt).toContain('lack of flesh and skeletal anatomy unmistakable');
  expect(prompt).toContain('Primary weapon: Rusty knife — A crooked, notched blade.');
  expect(prompt).toContain('Patchwork coat; Pot-lid shield');
  for (const absent of [
    'Snacks',
    'Spare axe',
    'Spare cloth',
    'Private campaign secret',
    'private-webhook',
  ])
    expect(prompt).not.toContain(absent);
  for (const style of ['whimsical', 'line art', 'limited color palette', 'solid cel shading'])
    expect(prompt).toContain(style);
});
it('omits blank pronouns and missing equipment rather than inventing personal features', () => {
  const prompt = characterImagePrompt(
    newCharacter({
      name: 'Nettle',
      pronouns: ' ',
      calling: { id: 'calling-witch', name: 'Witch' },
    }),
  );
  expect(prompt).toContain('fanciful hat');
  expect(prompt).not.toContain('Pronouns:');
  expect(prompt).not.toContain('Primary weapon:');
  expect(prompt).not.toContain('Armor or natural protection:');
});
it('describes a companion’s own creature traits and natural attack', () => {
  const prompt = characterImagePrompt(
    newCharacter({
      name: 'Mote',
      calling: { id: 'calling-witch-familiar', name: 'Familiar' },
      abilities: [
        { id: 'flying', name: 'Flying', details: 'perk', type: 'enhance' },
        { id: 'tiny', name: 'Tiny', details: 'perk', type: 'enhance' },
      ],
      equipment: [{ id: 'attack', name: 'Attack', desc: 'Bites, claws, pecks...', damage: 4 }],
    }),
  );
  expect(prompt).toContain('Portray the familiar itself');
  expect(prompt).toContain('Creature traits: Flying, Tiny.');
  expect(prompt).toContain('Primary natural attack: Attack — Bites, claws, pecks...');
});
it('keeps custom calling and equipment descriptions readable without copying HTML markup', () => {
  const prompt = characterImagePrompt(
    newCharacter({
      name: '<b>Pip</b>',
      calling: {
        id: 'custom',
        name: 'Artful Wanderer',
        desc: '<p>Wears a <strong>red &amp; gold</strong> scarf.</p><script>bad()</script>',
      },
    }),
  );
  expect(prompt).toContain('Create an image of Pip, an Artful Wanderer');
  expect(prompt).toContain('red & gold');
  expect(prompt).not.toContain('<');
  expect(prompt).not.toContain('bad()');
});
it('validates dropped and picked image files identically without uploading them', () => {
  const image = new File(['png bytes'], 'mote.png', { type: 'image/png' });
  expect(imageSelection([image])).toEqual({ file: image, error: '' });
  const svg = new File(['<svg/>'], 'mote.svg', { type: 'image/svg+xml' });
  expect(imageSelection([svg]).error).toContain('JPEG');
  expect(imageSelection([image, image])).toEqual({
    file: undefined,
    error: expect.stringContaining('one image'),
  });
  expect(imageSelection(null)).toEqual({ file: undefined, error: '' });
});
