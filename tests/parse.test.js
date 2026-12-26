import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseClue, groupRiddles } from '../parse.js';

const clues = JSON.parse(readFileSync(new URL('../clues.json', import.meta.url)));

test('the book runs from 1 to 1050 with no gaps', () => {
  assert.deepEqual(Object.keys(clues).map(Number), Array.from({ length: 1050 }, (_, i) => i + 1));
});

test('every clue parses, with no markup or part labels left in the text', () => {
  for (const [n, raw] of Object.entries(clues)) {
    const c = parseClue(raw);
    const texts = c.kind === 'riddle' ? c.parts.map(p => p.text) : [c.text];
    assert.ok(texts.length, `clue ${n} has no text`);
    for (const t of texts) {
      assert.ok(t, `clue ${n} is empty`);
      assert.doesNotMatch(t, /<|>|^\[|^\(\w+ parts?\)|^Part \d|^(i|ii|iii|iv|v)\. /i, `clue ${n}: ${t}`);
    }
  }
});

test('no clue heading is mistaken for a statement', () => {
  for (const [n, raw] of Object.entries(clues)) {
    if (/^[A-Z][A-Z]+ [A-Z][A-Z]/.test(raw)) assert.equal(parseClue(raw).kind, 'riddle', `clue ${n}`);
  }
});

test('part numbers fit inside the stated total', () => {
  for (const [n, raw] of Object.entries(clues)) {
    const c = parseClue(raw);
    if (c.kind !== 'riddle' || !c.total) continue;
    for (const p of c.parts) assert.ok(p.part >= 1 && p.part <= c.total, `clue ${n}`);
  }
});

test('each printed style is understood', () => {
  assert.deepEqual(parseClue(clues[4]), { kind: 'riddle', category: 'Motive', total: 4, parts: [
    { part: 3, text: 'Tea for how many?' }, { part: 4, text: 'Tilt an aircraft to save money.' }] });
  assert.deepEqual(parseClue(clues[460]).parts.map(p => p.part), [1, 3]);
  assert.deepEqual(parseClue(clues[624]), { kind: 'riddle', category: 'Method', total: null, parts: [
    { part: null, text: 'Whoever brought off such a spectacular crime would certainly walk tall.' }] });
  assert.equal(parseClue(clues[612]).parts[0].text.startsWith('A pretence'), true);
  assert.equal(parseClue(clues[601]).parts[0].part, 1);
  assert.equal(parseClue(clues[1]).kind, 'none');
  assert.equal(parseClue(clues[286]).kind, 'statement');
});

test('riddle parts from different clues join up and show what is missing', () => {
  const [g] = groupRiddles([{ n: 460 }, { n: 469 }], clues);
  assert.equal(g.category, 'Method');
  assert.deepEqual(g.items.map(p => p.part), [1, 2, 3, 4]);
  assert.deepEqual(g.missing, []);
  assert.deepEqual(groupRiddles([{ n: 4 }], clues)[0].missing, [1, 2]);
});

test('no clue text is entered under two numbers', () => {
  const seen = new Map();
  for (const [n, text] of Object.entries(clues)) {
    if (parseClue(text).kind === 'none') continue;
    assert.ok(!seen.has(text), `clues ${seen.get(text)} and ${n} are the same`);
    seen.set(text, n);
  }
});
