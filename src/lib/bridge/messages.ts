import type { RichRoll } from '@ttrpg-tools/sheet-bridge/rolls';
import type { Item, Magic } from '$lib/types';
import { wrap } from '$lib/util/array';

export function sheetRoll(
  name: string,
  label: string,
  sides: number[],
  values: number[],
): RichRoll {
  const total = Math.max(0, ...values);
  const kept = values.indexOf(total);
  return {
    characterName: name.trim() || 'Unnamed character',
    label: label.trim() || 'Roll',
    total,
    dice: sides.map((size, index) => ({
      sides: size,
      value: values[index],
      type: index === kept ? 'primary' : 'dropped',
    })),
    ...(sides.length > 1 && {
      formula: `Highest of ${sides.map((size) => 'd' + size).join(', ')}`,
      text: `Keep highest (${values.join(', ')}) = ${total}`,
    }),
  };
}

export function sheetCard(name: string, item: Item | Magic) {
  const details = [item.desc];
  if ('type' in item) details.push(`Type: ${item.type}`);
  if ('quantity' in item && item.quantity != null) details.push(`Quantity: ${item.quantity}`);
  if ('bulky' in item && item.bulky) details.push('Bulky');
  if ('armor' in item && item.armor) details.push(`Armor: ${item.armor}`);
  if (item.damage)
    details.push(
      `Damage: ${wrap(item.damage)
        .map((size) => 'd' + size)
        .join(' | ')}`,
    );
  if (item.blast) details.push('Blast');
  return {
    characterName: name.trim() || 'Unnamed character',
    title: item.name.trim() || 'Untitled',
    description: details.filter(Boolean).join('\n'),
  };
}
