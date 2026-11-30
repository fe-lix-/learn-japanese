// Shared by the web app, the tests, and the `npm run vocab` editor.
export const FIELDS = ['id', 'english', 'romaji', 'hiragana', 'katakana', 'kanji'];

const PATTERNS = {
  id: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  romaji: /^[a-zāēīōū][a-zāēīōū' -]*$/,
  hiragana: /^[ぁ-ゖー]+$/u,
  katakana: /^[ァ-ヺー]+$/u,
  // Real words may mix kanji with kana (e.g. 食べ物), but need at least one kanji.
  kanji: /^(?=.*\p{Script=Han})[\p{Script=Han}ぁ-ゖァ-ヺー々]+$/u,
};

export function validateVocabulary(words) {
  if (!Array.isArray(words)) return ['The vocabulary must be a JSON array.'];
  const errors = [];
  const ids = new Set();
  const spellings = new Map();
  words.forEach((word, index) => {
    if (!word || typeof word !== 'object' || Array.isArray(word)) {
      errors.push(`Entry ${index + 1}: must be an object.`);
      return;
    }
    const fail = message => errors.push(`${word.id || `Entry ${index + 1}`}: ${message}`);
    for (const key of Object.keys(word)) if (!FIELDS.includes(key)) fail(`unknown field "${key}".`);
    for (const key of ['id', 'romaji']) if (!word[key]) fail(`${key} is required.`);
    for (const [key, pattern] of Object.entries(PATTERNS)) {
      if (word[key] !== undefined && (typeof word[key] !== 'string' || !pattern.test(word[key]))) fail(`invalid ${key} "${word[key]}".`);
    }
    if (!Array.isArray(word.english) || !word.english.length || !word.english.every(meaning => typeof meaning === 'string' && meaning.trim())) fail('english needs at least one meaning.');
    if (word.kanji && !word.hiragana) fail('a word with kanji must have its hiragana spelling.');
    if (!word.hiragana && !word.katakana) fail('hiragana or katakana is required.');
    if (ids.has(word.id)) fail('duplicate id.');
    ids.add(word.id);
    const spelling = [word.kanji, word.hiragana, word.katakana].join('|');
    if (spellings.has(spelling)) fail(`same spelling as "${spellings.get(spelling)}"; add the meaning to that entry instead.`);
    spellings.set(spelling, word.id);
  });
  return errors;
}

// One entry per line keeps hand edits and diffs readable.
export function formatVocabulary(words) {
  const lines = words.map(word => '  ' + JSON.stringify(Object.fromEntries(FIELDS.filter(key => word[key] !== undefined).map(key => [key, word[key]]))));
  return lines.length ? `[\n${lines.join(',\n')}\n]\n` : '[]\n';
}
