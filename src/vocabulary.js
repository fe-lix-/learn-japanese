import words from './vocabulary.json' with { type: 'json' };

export const VOCABULARY = words;
// Same direction names as the other lessons: 'numerals' goes from English to
// Japanese, 'kanji' from Japanese to English.
export function randomVocabulary(count, pool = VOCABULARY) {
  const words = [...pool];
  for (let i = words.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [words[i], words[j]] = [words[j], words[i]];
  }
  return words.slice(0, count);
}

function cleanEnglish(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[’ʼ]/g, "'").replace(/[.,!?]/g, '').replace(/-/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^(?:to|a|an|the) /, '');
}

// "hot (weather)" accepts both "hot" and "hot weather".
function englishForms(meaning) {
  return [meaning, meaning.replace(/\([^)]*\)/g, ''), meaning.replace(/[()]/g, '')].map(cleanEnglish);
}

const cleanRomaji = text => text.normalize('NFKC').toLowerCase().replace(/[\s'’ʼ.,!?-]/g, '');
const cleanKana = text => text.normalize('NFKC').replace(/[\s。、.,!?]/g, '');

function matchesRomaji(canonical, entered) {
  const long = { ā: '(?:ā|aa)', ē: '(?:ē|ee|ei)', ī: '(?:ī|ii)', ō: '(?:ō|ou|oo)', ū: '(?:ū|uu)' };
  const pattern = cleanRomaji(canonical).replace(/[āēīōū]/g, vowel => long[vowel]);
  return new RegExp(`^${pattern}$`).test(cleanRomaji(entered));
}

function matchesJapanese(word, answer) {
  const kana = cleanKana(answer);
  return [word.kanji, word.hiragana, word.katakana].includes(kana) || matchesRomaji(word.romaji, answer);
}

export function isVocabularyCorrect(word, answer, promptKind = 'kanji', pool = VOCABULARY) {
  const entered = (answer ?? '').trim();
  if (!entered) return false;
  if (promptKind === 'kanji') return word.english.some(meaning => englishForms(meaning).includes(cleanEnglish(entered)));
  // The English prompt is the first meaning, so any word sharing it is a fair answer.
  const shown = cleanEnglish(word.english[0]);
  const synonyms = pool.filter(other => other.english.some(meaning => cleanEnglish(meaning) === shown));
  return [word, ...synonyms].some(candidate => matchesJapanese(candidate, entered));
}

export function vocabularyExpectedAnswer(word, promptKind, entered = '') {
  if (promptKind === 'kanji') return word.english[0];
  const normalized = entered.normalize('NFKC');
  if (/\p{Script=Han}/u.test(normalized) && word.kanji) return word.kanji;
  if (/[a-zāēīōū]/i.test(normalized)) {
    if (/[āēīōū]/i.test(normalized)) return word.romaji;
    return word.romaji.replace(/ā/g, 'aa').replace(/ē/g, 'ee').replace(/ī/g, 'ii').replace(/ō/g, 'ou').replace(/ū/g, 'uu');
  }
  return word.hiragana ?? word.katakana;
}
