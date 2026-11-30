import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateVocabulary } from './vocabulary-schema.js';
import { VOCABULARY, randomVocabulary, isVocabularyCorrect, vocabularyExpectedAnswer } from './vocabulary.js';

const find = id => VOCABULARY.find(word => word.id === id);

test('the vocabulary file is valid', () => {
  assert.deepEqual(validateVocabulary(VOCABULARY), []);
});
test('kanji requires hiragana', () => {
  const errors = validateVocabulary([{ id: 'mizu', english: ['water'], romaji: 'mizu', kanji: '水' }]);
  assert.ok(errors.some(error => error.includes('must have its hiragana')));
});
test('both directions accept their expected answers', () => {
  for (const word of VOCABULARY) {
    for (const kind of ['numerals', 'kanji']) {
      assert.ok(isVocabularyCorrect(word, vocabularyExpectedAnswer(word, kind), kind), `${word.id} ${kind}`);
      assert.equal(isVocabularyCorrect(word, 'zzz', kind), false);
      assert.equal(isVocabularyCorrect(word, '', kind), false);
    }
    for (const answer of [word.kanji, word.hiragana, word.katakana, word.romaji].filter(Boolean)) {
      assert.ok(isVocabularyCorrect(word, answer, 'numerals'), `${word.id}: ${answer}`);
      assert.equal(isVocabularyCorrect(word, answer, 'kanji'), word.english.includes(answer));
    }
  }
});
test('accepts common spelling variants', () => {
  for (const answer of ['eat', 'To Eat', ' to eat. ']) assert.ok(isVocabularyCorrect(find('taberu'), answer), answer);
  assert.ok(isVocabularyCorrect(find('atsui'), 'hot'));
  for (const answer of ['gakkō', 'gakkou', 'GAKKOO', 'がっこう', '学校']) assert.ok(isVocabularyCorrect(find('gakko'), answer, 'numerals'), answer);
  assert.equal(isVocabularyCorrect(find('gakko'), 'gakko', 'numerals'), false);
});
test('accepts any word that shares the English prompt', () => {
  const pool = [
    { id: 'a', english: ['hot'], romaji: 'atsui', hiragana: 'あつい', kanji: '暑い' },
    { id: 'b', english: ['spicy', 'hot'], romaji: 'karai', hiragana: 'からい' },
  ];
  assert.ok(isVocabularyCorrect(pool[0], 'からい', 'numerals', pool));
  assert.equal(isVocabularyCorrect(pool[1], 'あつい', 'numerals', pool), false);
});
test('random sets hold distinct words', () => {
  const set = randomVocabulary(6);
  assert.equal(new Set(set.map(word => word.id)).size, 6);
  assert.deepEqual(randomVocabulary(6, []), []);
});
test('command line adds, edits, removes, and refuses invalid words', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vocab-'));
  const file = join(directory, 'words.json');
  const script = fileURLToPath(new URL('../scripts/vocab.js', import.meta.url));
  const run = (...args) => execFileSync(process.execPath, [script, ...args, '--file', file], { encoding: 'utf8', stdio: 'pipe' });
  const read = async () => JSON.parse(await readFile(file, 'utf8'));
  try {
    await writeFile(file, '[]\n');
    run('add', '--en', 'water', '--ro', 'mizu', '--hi', 'みず', '--kanji', '水');
    assert.deepEqual(await read(), [{ id: 'mizu', english: ['water'], romaji: 'mizu', hiragana: 'みず', kanji: '水' }]);
    assert.throws(() => run('add', '--en', 'fire', '--ro', 'hi', '--kanji', '火'), /hiragana spelling/);
    assert.throws(() => run('edit', 'mizu', '--hi', ''), /hiragana spelling/);
    assert.equal((await read()).length, 1);
    run('edit', 'mizu', '--en', 'water', '--en', 'cold water', '--kanji', '');
    assert.deepEqual((await read())[0].english, ['water', 'cold water']);
    assert.equal((await read())[0].kanji, undefined);
    assert.match(run('list', 'cold'), /1 of 1 words/);
    run('remove', 'mizu');
    assert.deepEqual(await read(), []);
    assert.throws(() => run('remove', 'mizu'), /No word with id/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
