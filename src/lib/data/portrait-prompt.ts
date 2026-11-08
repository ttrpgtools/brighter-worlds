import type { Character, Item } from '$lib/types';
import { isCompanionCalling } from './companion-types';

/** Visual cues from the Callings, without inventing a species, gender or body type. */
const callingAppearance: Record<string, string> = {
  'calling-alchemist': 'An inventive fantasy alchemist who brews potions from natural ingredients.',
  'calling-animals-companion': 'An adventurer with a special bond to a loyal creature companion.',
  'calling-archivist': 'A traveling collector of knowledge and stories, with a scholarly air.',
  'calling-artificer': 'An inventive maker and tinkerer with distinctive hand-crafted equipment.',
  'calling-bag-bones':
    'IMPORTANT: this character is an animated skeleton, with an exposed skull and bare bones, not a living person wearing a skeleton costume. Make the lack of flesh and skeletal anatomy unmistakable, with a lively, expressive pose.',
  'calling-blessed-water':
    'An adventurer blessed by a water spirit or watery patron; use gentle water motifs.',
  'calling-cleric-small-gods': 'A priest of a small god, in distinctive holy vestments.',
  'calling-crystal-wizard':
    'A wizard attuned to whispering crystals, with crystalline magical details.',
  'calling-demonic-sorcerer':
    'A sorcerer whose mind houses an incorporeal demon. The demon is an unseen spirit, not a separate physical creature.',
  'calling-devoted':
    'A resolute adventurer whose equipment bears emblems of a deeply held devotion.',
  'calling-grimblade': 'A magical warrior associated with a very large, spell-bearing weapon.',
  'calling-runewright': 'A patient magical craftsperson who engraves symbols of power.',
  'calling-sneaky-bastard':
    'A mischievous, elusive adventurer with a dramatic cloak and a knack for deception.',
  'calling-soulbearer':
    'A keeper and shepherd of creature souls, with a gentle supernatural presence.',
  'calling-witch':
    'A keeper of magical secrets, with a fanciful hat and a mystic bond to a familiar.',
  'calling-witch-familiar':
    'A small magically bonded creature. Portray the familiar itself rather than its witch; do not assume it is a cat or a humanoid.',
  'calling-animal':
    'A loyal creature companion. Portray the creature itself rather than its adventurer; its species is open to interpretation.',
};
function text(value: string | undefined) {
  return (value ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(
      /&(?:amp|lt|gt|quot|apos|nbsp|#39);/g,
      (entity) =>
        ({
          '&amp;': '&',
          '&lt;': '<',
          '&gt;': '>',
          '&quot;': '"',
          '&apos;': "'",
          '&#39;': "'",
          '&nbsp;': ' ',
        })[entity] ?? entity,
    )
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}
function itemDescription(item: Item) {
  return [text(item.name) || 'unnamed item', text(item.desc)].filter(Boolean).join(' — ');
}
export function characterImagePrompt(
  character: Pick<Character, 'name' | 'pronouns' | 'calling' | 'equipment' | 'abilities'>,
) {
  const name = text(character.name) || 'a Brighter Worlds character';
  const calling = text(character.calling.name);
  const companion = isCompanionCalling(character.calling.id);
  const weapon = character.equipment.find((item) =>
    (Array.isArray(item.damage) ? item.damage : [item.damage]).some(
      (die) => typeof die === 'number' && die > 0,
    ),
  );
  const armor = character.equipment.filter(
    (item) => typeof item.armor === 'number' && item.armor > 0,
  );
  const perks = companion
    ? character.abilities
        .filter(
          (ability) => ability.type === 'enhance' && ability.details?.toLowerCase() === 'perk',
        )
        .map((ability) => text(ability.name))
        .filter(Boolean)
    : [];
  return [
    `Create an image of ${name}${calling ? `, ${/^[aeiou]/i.test(calling) ? 'an' : 'a'} ${calling} in Brighter Worlds` : ', in the whimsical fantasy world of Brighter Worlds'}.`,
    text(character.pronouns) ? `Pronouns: ${text(character.pronouns)}.` : '',
    callingAppearance[character.calling.id] || text(character.calling.desc),
    perks.length
      ? `Creature traits: ${perks.join(', ')}. Let these guide the creature’s appearance.`
      : '',
    weapon
      ? `${companion ? 'Primary natural attack' : 'Primary weapon'}: ${itemDescription(weapon)}.`
      : '',
    armor.length ? `Armor or natural protection: ${armor.map(itemDescription).join('; ')}.` : '',
    'Composition: a square character portrait with a clear face and readable silhouette, a lively bust portrait pose and a simple background. Keep distinctive equipment visible where practical. Keep important details out of the corners as the image may appear in a circle cutout.',
    'Style: whimsical, fanciful and fun fantasy storybook cartoon. Expressive hand-drawn line art, clean playful outlines, a small limited color palette, flat colors and solid cel shading. Warm, charming and full of personality. No text or watermark.',
  ]
    .filter(Boolean)
    .join('\n');
}
