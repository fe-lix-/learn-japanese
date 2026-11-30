#!/usr/bin/env node
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { validateVocabulary, formatVocabulary } from '../src/vocabulary-schema.js';

const HELP = `Edit the vocabulary list (src/vocabulary.json).

  npm run vocab -- list [search]
  npm run vocab -- add --en <meaning> --ro <romaji> [--hi <hiragana>] [--ka <katakana>] [--kanji <kanji>] [--id <id>]
  npm run vocab -- edit <id> [--en ...] [--ro ...] [--hi ...] [--ka ...] [--kanji ...] [--id <new-id>]
  npm run vocab -- remove <id>
  npm run vocab -- check

Repeat --en for several accepted meanings (the first is shown as the answer).
In "edit", --en replaces all meanings, and an empty value ("") clears a field.

Example:
  npm run vocab -- add --en water --ro mizu --hi みず --kanji 水`;

const OPTIONS = { en: 'english', ro: 'romaji', hi: 'hiragana', ka: 'katakana', kanji: 'kanji', id: 'id' };

function fail(message) {
  throw new Error(message);
}

function run(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ...Object.fromEntries(Object.keys(OPTIONS).map(name => [name, { type: 'string', multiple: name === 'en' }])),
      file: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command, target, ...extra] = positionals;
  if (values.help || !command || command === 'help') return console.log(HELP);
  if (extra.length) fail(`Unexpected argument "${extra[0]}". Quote values that contain spaces.`);

  const file = values.file ?? fileURLToPath(new URL('../src/vocabulary.json', import.meta.url));
  const words = JSON.parse(readFileSync(file, 'utf8'));
  const given = Object.keys(OPTIONS).filter(name => values[name] !== undefined);
  const clean = value => value.normalize('NFC').trim();
  const find = () => words.findIndex(word => word.id === target) >= 0
    ? words.findIndex(word => word.id === target)
    : fail(target ? `No word with id "${target}". Try: npm run vocab -- list ${target}` : `Usage: npm run vocab -- ${command} <id>`);
  const describe = word => [word.id, word.kanji, word.hiragana, word.katakana, word.romaji, word.english.join(', ')].filter(Boolean).join('  ');
  const save = () => {
    const errors = validateVocabulary(words);
    if (errors.length) fail(`Nothing saved.\n${errors.join('\n')}`);
    // Write beside the target, then rename, so an interrupted save keeps the old file.
    writeFileSync(`${file}.tmp`, formatVocabulary(words));
    renameSync(`${file}.tmp`, file);
  };
  const apply = word => {
    for (const name of given) {
      const key = OPTIONS[name];
      const value = name === 'en' ? values.en.map(clean).filter(Boolean) : clean(values[name]);
      if (value.length) word[key] = value;
      else delete word[key];
    }
    return word;
  };

  if (command === 'list') {
    const search = (target ?? '').toLowerCase();
    const found = words.filter(word => describe(word).toLowerCase().includes(search));
    for (const word of found) console.log(describe(word));
    console.log(`${found.length} of ${words.length} words`);
  } else if (command === 'check') {
    const errors = validateVocabulary(words);
    if (errors.length) fail(errors.join('\n'));
    console.log(`${words.length} words, no problems.`);
  } else if (command === 'add') {
    if (target) fail(`Unexpected argument "${target}". Use options such as --en and --ro.`);
    const word = apply({});
    if (!values.id && word.romaji) {
      const base = word.romaji.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'word';
      let id = base;
      for (let suffix = 2; words.some(other => other.id === id); suffix++) id = `${base}-${suffix}`;
      word.id = id;
    }
    words.push(word);
    save();
    console.log(`Added: ${describe(word)}`);
  } else if (command === 'edit') {
    const index = find();
    if (!given.length) fail('Nothing to change. Pass at least one field, such as --en.');
    words[index] = apply({ ...words[index] });
    save();
    console.log(`Updated: ${describe(words[index])}`);
  } else if (command === 'remove') {
    const [removed] = words.splice(find(), 1);
    save();
    console.log(`Removed: ${describe(removed)}`);
  } else {
    fail(`Unknown command "${command}".\n\n${HELP}`);
  }
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
