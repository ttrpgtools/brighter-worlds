import { expect, it } from 'vitest';
import { newCharacter } from './account-creation';
import { assertSheet, buildBundle, hydrateSheet, validateBundle } from './sheet-format/codec';
import fixture from './sheet-format/fixtures/sheet-v1.json';
import { imageFileError, imageUrlError } from './images';
import { portableCharacter } from './account-persistence';
import type { SheetDocumentV1 } from './sheet-format/types';

it.each(['calling-witch', 'calling-animal', 'calling-witch-familiar'])(
  'preserves a portrait through local/native/account/file copies for %s',
  async (callingId) => {
    const character = newCharacter(
      {
        name: 'Pip',
        calling: { id: callingId, name: 'Character' },
        avatar: 'https://images.example.test/pip.webp',
      },
      'pip',
    );
    const { bundle, warnings } = await buildBundle(new Map([['pip', character]]), ['pip'], null);
    expect(warnings).toEqual([]);
    const assets = await validateBundle(JSON.parse(JSON.stringify(bundle)));
    const restored = hydrateSheet(
      bundle.sheets[0],
      assets,
      new Map([['pip', 'copy']]),
      new Set(['pip']),
    );
    expect(restored.avatar).toBe(character.avatar);
    expect(restored.id).toBe('copy');
    expect((await portableCharacter(character)).character.avatar).toBe(character.avatar);
  },
);
it('keeps existing v1 documents without portraits valid and rejects non-portable portrait URLs', () => {
  assertSheet(fixture);
  for (const avatar of [
    'javascript:alert(1)',
    'data:image/png;base64,abc',
    '/local.webp',
    'https://user:pass@example.test/a.webp',
  ]) {
    const document = structuredClone(fixture) as SheetDocumentV1;
    document.character.avatar = avatar;
    expect(() => assertSheet(document)).toThrow();
    expect(imageUrlError(avatar)).not.toBe('');
  }
  expect(imageUrlError('')).toBe('');
  expect(imageFileError({ size: 5 * 1024 * 1024 + 1, type: 'image/png' })).toContain('5 MiB');
  expect(imageFileError({ size: 100, type: 'image/svg+xml' })).toContain('JPEG');
});
