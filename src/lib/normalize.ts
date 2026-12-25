// Letters that NFKD does not take apart.
const letters: Record<string, string> = {
  ß: 'ss',
  ø: 'o',
  ł: 'l',
  æ: 'ae',
  œ: 'oe',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ħ: 'h',
  ŋ: 'ng',
  ə: 'e',
  ı: 'i',
  ς: 'σ',
  // Persian and Urdu spellings of Arabic letters.
  ی: 'ي',
  ک: 'ك',
};

/**
 * The key a city name is matched by, for the game and the data pipeline: no
 * case, accents, punctuation or spaces; "Saint"/"Sankt" as "st"; "oe", "ae" and
 * "ue" as the plain vowel, so "Köln", "Koln" and "Koeln" are one.
 */
export function normalize(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      // Accents, Hebrew and Arabic vowel marks, apostrophes and the like.
      .replace(
        /[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670\u0640'’ʼʻʿʾ‘`´′]/g,
        '',
      )
      .replace(/[ßøłæœđðþħŋəıςیک]/g, (c) => letters[c]!)
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
      .replace(/saint|sankt/g, 'st')
      .replace(/([aou])e/g, '$1')
  );
}
