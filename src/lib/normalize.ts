const letters: Record<string, string> = {
  ß: 'ss',
  ø: 'o',
  ł: 'l',
  æ: 'ae',
  œ: 'oe',
  đ: 'd',
  ı: 'i',
};

/**
 * The key a city name is matched by, for the game and the data pipeline: no
 * case, accents, punctuation or spaces; "Saint"/"Sankt" as "st"; "oe", "ae" and
 * "ue" as the plain vowel, so "Köln", "Koln" and "Koeln" are one.
 */
export function normalize(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’ʼ‘`´]/g, '')
    .replace(/[ßøłæœđı]/g, (c) => letters[c]!)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map((word) => (word === 'saint' || word === 'sankt' ? 'st' : word))
    .join('')
    .replace(/([aou])e/g, '$1');
}
