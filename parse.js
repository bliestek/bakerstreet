// Turns the raw text of a clue into something the page can lay out.
// The book prints riddles in several styles, for example
//   KILLER CLUE [2 Parts] <p>Part 1: ...</p>
//   METHOD CLUE (Four Parts) i. ... iii. ...
//   THIEF CLUE Saintly knight!
// Everything else is a plain statement.

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
const HEADING = /^((?:[A-Z][A-Z/ ]*?\bCLUES?\b(?: FOR [A-Z ]+[A-Z])?)|[A-Z][A-Z ]+[A-Z](?=\s*[[(<]))\s*:?\s*/;
const TOTAL = /^[[(]\s*(\w+)\s+parts?\s*[\])]\s*/i;
const SINGLE = /^\(Part ([IV]+)\)\s*/;

const sentence = s => s.charAt(0) + s.slice(1).toLowerCase();

function category(heading) {
  const name = heading
    .replace(/\bCLUES?\b/, '')
    .replace(/^COMPLETE /, '')
    .replace(/\s+/g, ' ')
    .trim();
  return sentence(name)
    .replace(/^Holmes whereabouts$/, "Holmes' whereabouts")
    .replace(/^Whereabout /, 'Whereabouts ')
    .replace(/^Revolver\/bank$/, 'Revolver / bank');
}

function splitParts(body, numbered) {
  const chunks = body.includes('<p>')
    ? [...body.matchAll(/<p>(.*?)<\/p>/g)].map(m => m[1].trim())
    : [body.trim()];
  const parts = [];
  for (const chunk of chunks) {
    const label = chunk.match(/^Part (\d+):\s*(.*)$/);
    if (label) {
      parts.push({ part: +label[1], text: label[2] });
      continue;
    }
    if (!numbered && !/^(i|ii|iii|iv|v)\. /.test(chunk)) {
      parts.push({ part: null, text: chunk });
      continue;
    }
    // "i. first riddle iii. third riddle"
    const marks = [...chunk.matchAll(/(?:^|\s)(iii|ii|iv|i|v)\.\s/g)];
    if (!marks.length) parts.push({ part: null, text: chunk });
    marks.forEach((m, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].index : chunk.length;
      parts.push({ part: ROMAN[m[1]], text: chunk.slice(m.index + m[0].length, end).trim() });
    });
  }
  return parts;
}

export function parseClue(raw) {
  const text = raw.trim();
  if (/^no clue\.?$/i.test(text)) return { kind: 'none', text: 'No clue here.' };

  const head = text.match(HEADING);
  if (!head) return { kind: 'statement', text };

  let rest = text.slice(head[0].length);
  let total = null;
  let only = null;
  const t = rest.match(TOTAL);
  if (t) {
    total = WORDS[t[1].toLowerCase()] ?? Number(t[1]);
    rest = rest.slice(t[0].length);
  }
  const s = rest.match(SINGLE);
  if (s) {
    only = ROMAN[s[1].toLowerCase()];
    rest = rest.slice(s[0].length);
  }
  const parts = splitParts(rest, total !== null);
  if (only) parts[0].part = only;
  return { kind: 'riddle', category: category(head[1]), total, parts };
}

// Clues whose text is printed under more than one number. In the clue file these are
// almost certainly copying mistakes, so the page asks players to check the book.
export function repeatedClues(clues) {
  const byText = new Map();
  for (const [n, text] of Object.entries(clues)) {
    if (parseClue(text).kind === 'none') continue;
    byText.set(text, [...(byText.get(text) ?? []), Number(n)]);
  }
  const repeats = new Map();
  for (const numbers of byText.values()) {
    if (numbers.length > 1) numbers.forEach(n => repeats.set(n, numbers.filter(m => m !== n)));
  }
  return repeats;
}

// Groups the riddles found in a case so that "Killer, part 1" and "Killer, part 2" sit together.
export function groupRiddles(found, clues) {
  const groups = new Map();
  for (const entry of found) {
    const clue = parseClue(clues[entry.n] ?? '');
    if (clue.kind !== 'riddle') continue;
    if (!groups.has(clue.category)) groups.set(clue.category, { category: clue.category, total: 0, items: [] });
    const g = groups.get(clue.category);
    g.total = Math.max(g.total, clue.total ?? 0, ...clue.parts.map(p => p.part ?? 0));
    clue.parts.forEach((p, i) => g.items.push({ ...p, n: entry.n, index: i }));
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => (a.part ?? 99) - (b.part ?? 99));
    const have = new Set(g.items.map(p => p.part));
    g.missing = Array.from({ length: g.total }, (_, i) => i + 1).filter(n => !have.has(n));
  }
  return [...groups.values()];
}
