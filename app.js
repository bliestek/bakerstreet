import { parseClue, groupRiddles, repeatedClues } from './parse.js';

const PLACES = ['Bank', "Boar's Head", 'Carriage Depot', 'Chemist', 'Docks', 'Hotel', 'Locksmith', 'Museum',
  'Newsagent', 'Park', 'Pawnbroker', 'Scotland Yard', 'Theatre', 'Tobacconist'];
const KEY = 'bakerstreet.v2';
const OLD_KEY = 'savedClues'; // version 1.1 kept a flat list of strings here

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Small element builder. Text always goes in as text, never as markup.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}
function icon(d) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return t.content.firstChild;
}
const CROSS = 'M4 4l12 12M16 4L4 16';
const PENCIL = 'M3 17l1-4L14 3l3 3L7 16z';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- Saved state ---------- */

let clues = null;
let repeats = new Map();
let shown = null; // number of the clue on screen

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function blankCase(name) {
  return { id: newId(), name, found: [], notes: '' };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.cases?.length) return saved;
  } catch { /* unreadable or blocked storage: start fresh */ }
  const first = blankCase('First case');
  try {
    const old = JSON.parse(localStorage.getItem(OLD_KEY)) ?? [];
    const numbers = old.map(s => Number(/^Clue #(\d+):/.exec(s)?.[1])).filter(n => n >= 1 && n <= 1050);
    if (numbers.length) {
      first.name = 'Earlier clues';
      first.found = [...new Set(numbers)].map(n => ({ n, place: '', note: '', answers: {} }));
    }
  } catch { /* nothing to bring over */ }
  return { active: first.id, cases: [first] };
}

let state = load();

let warned = false;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    if (!warned) toast("This browser won't save your casebook. Keep this page open while you play.");
    warned = true;
  }
}
const current = () => state.cases.find(c => c.id === state.active) ?? state.cases[0];
const entryFor = n => current().found.find(e => e.n === n);

// Two tabs open at once: take whatever the other one just saved.
addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { state = JSON.parse(e.newValue); } catch { return; }
  if (shown && !entryFor(shown)) cover();
  render();
});

/* ---------- Undo ---------- */

let toastTimer;
function toast(message, undo) {
  $('toast').hidden = false;
  $('toast').firstElementChild.textContent = message;
  const button = $('toast').lastElementChild;
  button.hidden = !undo;
  button.onclick = () => { $('toast').hidden = true; undo(); save(); render(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000);
}

/* ---------- Looking up ---------- */

const input = $('number');
function hint(text = '') { $('hint').textContent = text; }

function press(key) {
  if (key === 'clear') input.value = '';
  else if (key === 'back') input.value = input.value.slice(0, -1);
  else if (input.value.length < 4) input.value += key;
  hint();
}
$('keys').addEventListener('click', e => {
  const key = e.target.closest('button')?.dataset.key;
  if (key) press(key);
});
input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); hint(); });
// Number keys work anywhere on the page, so a keyboard never needs a click first.
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || $('cases').open) return;
  if (e.target.matches('input, textarea, select')) return;
  if (/^\d$/.test(e.key)) { e.preventDefault(); go('lookup'); cover(); press(e.key); input.focus(); }
  else if (e.key === 'Escape' && shown) cover();
});

$('dial').addEventListener('submit', e => {
  e.preventDefault();
  if (!clues) return hint('Still fetching the clue book. Try again in a moment.');
  const n = Number(input.value);
  if (!input.value) return hint('Enter the number from your case card.');
  if (!(n in clues)) return hint('Clue numbers run from 1 to 1050.');
  if (!entryFor(n)) {
    current().found.push({ n, place: '', note: '', answers: {} });
    save();
  }
  openClue(n);
  renderCasebook();
});

function cover() {
  shown = null;
  $('clue').hidden = true;
  $('dial').hidden = false;
  input.value = '';
  hint();
}

function openClue(n) {
  shown = n;
  go('lookup');
  renderClue();
  $('dial').hidden = true;
  $('clue').hidden = false;
  $('clue').focus({ preventScroll: true });
  if (innerWidth < 900) scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
}

function answerField(entry, index, where) {
  const id = `${where}-${entry.n}-${index}`;
  return el('div', { className: 'field' },
    el('label', { htmlFor: id }, 'Your answer'),
    el('input', {
      id, className: 'text', value: entry.answers[index] ?? '', autocomplete: 'off', maxLength: 60,
      oninput: e => {
        entry.answers[index] = e.target.value;
        save();
        // Keep the other copy of this field, and the joined-up answer, in step without redrawing.
        const twin = $(`${where === 'clue' ? 'book' : 'clue'}-${entry.n}-${index}`);
        if (twin) twin.value = e.target.value;
        updateSolved();
      },
    }));
}

function renderClue() {
  const n = shown;
  const entry = entryFor(n);
  const clue = parseClue(clues[n]);
  const card = $('clue');
  const body = [el('div', { className: 'no' }, String(n))];

  if (clue.kind === 'riddle') {
    body.push(el('h2', {}, `${clue.category} clue`));
    if (clue.total) body.push(el('p', { className: 'sub' }, `This answer comes in ${plural(clue.total, 'part')}.`));
    body.push(el('div', { className: 'riddles' }, clue.parts.map((p, i) =>
      el('div', { className: 'riddle' },
        p.part && el('small', {}, `Part ${p.part}`),
        el('p', {}, p.text),
        answerField(entry, i, 'clue')))));
  } else {
    body.push(el('p', { className: 'statement' }, clue.text));
  }

  const same = repeats.get(n);
  if (same) {
    body.push(el('p', { className: 'warn' },
      `Check this one in the paper clue book. The app has the same text under ${same.join(' and ')}, so it may have been copied in wrongly.`));
  }

  body.push(
    el('div', { className: 'field' },
      el('label', { htmlFor: 'place' }, 'Found at'),
      el('select', { id: 'place', onchange: e => { entry.place = e.target.value; save(); renderCasebook(); } },
        el('option', { value: '' }, 'Choose a place'),
        PLACES.map(p => el('option', { value: p, selected: entry.place === p }, p)))),
    el('div', { className: 'field' },
      el('label', { htmlFor: 'note' }, 'Note to self'),
      el('input', { id: 'note', className: 'text', value: entry.note, autocomplete: 'off', maxLength: 200,
        oninput: e => { entry.note = e.target.value; save(); },
        onchange: renderCasebook })),
    el('button', { type: 'button', className: 'primary', onclick: () => { cover(); input.focus({ preventScroll: true }); } }, 'Hide and look up another'));
  card.replaceChildren(...body);
}

/* ---------- Casebook ---------- */

function removeClue(n) {
  const c = current();
  const at = c.found.findIndex(e => e.n === n);
  const [gone] = c.found.splice(at, 1);
  if (shown === n) cover();
  save();
  render();
  toast(`Clue ${n} removed`, () => { c.found.splice(at, 0, gone); });
}

const removeButton = n => el('button', { type: 'button', className: 'x', 'aria-label': `Remove clue ${n}`, onclick: () => removeClue(n) }, icon(CROSS));

function solvedText(group) {
  if (!group.total) return '';
  const words = Array.from({ length: group.total }, (_, i) => {
    const p = group.items.find(q => q.part === i + 1);
    return (p && entryFor(p.n).answers[p.index]?.trim()) || '…';
  });
  return words.every(w => w === '…') ? '' : words.join(' ');
}
function updateSolved() {
  const groups = groupRiddles(current().found, clues);
  for (const node of document.querySelectorAll('.solved')) {
    const g = groups.find(x => x.category === node.dataset.category);
    if (g) node.textContent = solvedText(g);
  }
}

function riddleBlock(group) {
  const rows = group.items.map(p => [p.part ?? 99, el('div', { className: 'riddle' },
    el('small', {}, p.part ? `Part ${p.part}, from ` : 'From ',
      el('button', { type: 'button', className: 'num', onclick: () => openClue(p.n) }, `clue ${p.n}`)),
    el('p', {}, p.text),
    answerField(entryFor(p.n), p.index, 'book'))]);
  for (const n of group.missing) rows.push([n, el('div', { className: 'riddle gap' }, `Part ${n} not found yet`)]);
  rows.sort((a, b) => a[0] - b[0]);
  return el('div', { className: 'block' },
    el('div', { className: 'row' }, el('h3', {}, group.category),
      el('span', { className: 'solved', 'data-category': group.category }, solvedText(group))),
    rows.map(r => r[1]));
}

function renderCasebook() {
  if (!clues) return;
  const c = current();
  const kinds = c.found.map(e => [e, parseClue(clues[e.n])]);
  const statements = kinds.filter(([, k]) => k.kind === 'statement');
  const riddles = kinds.filter(([, k]) => k.kind === 'riddle');
  const dead = kinds.filter(([, k]) => k.kind === 'none').map(([e]) => e);

  const parts = [el('h2', {}, c.name),
    el('p', { className: 'sub' }, c.found.length ? `${plural(c.found.length, 'clue')} looked up` : 'Nothing looked up yet')];

  if (!c.found.length) {
    parts.push(el('p', { className: 'empty' }, 'Every clue you reveal is kept here. Riddles in several parts are put together for you as you find them.'));
  }
  parts.push(...groupRiddles(c.found, clues).map(riddleBlock));

  if (statements.length) {
    parts.push(el('div', { className: 'block' }, el('div', { className: 'row' }, el('h3', {}, 'Evidence')),
      statements.map(([e, k]) => el('div', { className: 'entry' },
        el('button', { type: 'button', className: 'num', 'aria-label': `Open clue ${e.n}`, onclick: () => openClue(e.n) }, String(e.n)),
        el('div', {}, el('p', {}, k.text), (e.place || e.note) && el('p', { className: 'sub' }, [e.place, e.note].filter(Boolean).join(': '))),
        removeButton(e.n)))));
  }
  // Riddles are laid out by answer above, so their place, note and remove button live here.
  if (riddles.length) {
    parts.push(el('div', { className: 'block' }, el('div', { className: 'row' }, el('h3', {}, 'Riddle clues found')),
      riddles.map(([e, k]) => el('div', { className: 'entry' },
        el('button', { type: 'button', className: 'num', 'aria-label': `Open clue ${e.n}`, onclick: () => openClue(e.n) }, String(e.n)),
        el('div', {}, el('p', {}, k.category), (e.place || e.note) && el('p', { className: 'sub' }, [e.place, e.note].filter(Boolean).join(': '))),
        removeButton(e.n)))));
  }
  if (dead.length) {
    parts.push(el('div', { className: 'block' }, el('div', { className: 'row' }, el('h3', {}, 'No clue at')),
      el('div', { className: 'chips' }, dead.map(e =>
        el('button', { type: 'button', onclick: () => openClue(e.n) }, e.place ? `${e.n}, ${e.place}` : String(e.n))))));
  }

  parts.push(el('div', { className: 'block' },
    el('h3', {}, el('label', { htmlFor: 'notes' }, 'Suspects and theories')),
    el('textarea', { id: 'notes', value: c.notes, placeholder: 'Who, how and why?', oninput: e => { c.notes = e.target.value; save(); } })));
  if (c.found.length) {
    parts.push(el('div', { className: 'block' },
      el('button', { type: 'button', className: 'plain', onclick: copyCase }, 'Copy casebook as text')));
  }

  $('casebook').replaceChildren(...parts);
  $('count').textContent = c.found.length ? `(${c.found.length})` : '';
  $('case-name').textContent = c.name;
}

function caseAsText() {
  const c = current();
  const lines = [c.name, ''];
  for (const e of c.found) {
    const k = parseClue(clues[e.n]);
    lines.push(`${e.n}${e.place ? ` (${e.place})` : ''}: ${k.kind === 'riddle' ? `${k.category} clue` : k.text}`);
    if (k.kind === 'riddle') k.parts.forEach((p, i) => lines.push(
      `  ${p.part ? `Part ${p.part}${k.total ? ` of ${k.total}` : ''}: ` : ''}${p.text}${e.answers[i] ? ` [${e.answers[i]}]` : ''}`));
    if (e.note) lines.push(`  Note: ${e.note}`);
  }
  if (c.notes) lines.push('', 'Theories:', c.notes);
  return lines.join('\n');
}
async function copyCase() {
  try {
    await navigator.clipboard.writeText(caseAsText());
    toast('Casebook copied');
  } catch {
    toast("Couldn't copy. Your browser blocked it.");
  }
}

/* ---------- Cases ---------- */

function openCase(id) {
  state.active = id;
  cover();
  save();
  render();
  $('cases').close();
}

function renderCases(renaming) {
  $('case-list').replaceChildren(...state.cases.map(c => {
    if (c.id === renaming) {
      const field = el('input', { className: 'text', value: c.name, maxLength: 60, 'aria-label': 'Case name' });
      const done = () => { c.name = field.value.trim() || c.name; save(); render(); };
      field.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
      return el('li', { className: 'renaming' }, field, el('button', { type: 'button', className: 'plain', onclick: done }, 'Save'));
    }
    return el('li', {},
      el('button', { type: 'button', className: 'open', onclick: () => openCase(c.id) },
        el('b', {}, c.name), el('span', { className: 'sub' }, `${plural(c.found.length, 'clue')}${c.id === state.active ? ', open now' : ''}`)),
      el('button', { type: 'button', className: 'x', 'aria-label': `Rename ${c.name}`, onclick: () => { renderCases(c.id); $('case-list').querySelector('input').focus(); } }, icon(PENCIL)),
      el('button', { type: 'button', className: 'x', 'aria-label': `Delete ${c.name}`, onclick: () => deleteCase(c) }, icon(CROSS)));
  }));
}

function deleteCase(c) {
  const before = { active: state.active, cases: [...state.cases] };
  state.cases = state.cases.filter(x => x !== c);
  if (!state.cases.length) state.cases.push(blankCase('First case'));
  if (state.active === c.id) { state.active = state.cases.at(-1).id; cover(); }
  save();
  render();
  $('cases').close(); // so the undo message isn't trapped behind the dialog
  toast(`${c.name} deleted`, () => { state.active = before.active; state.cases = before.cases; cover(); });
}

$('case-button').addEventListener('click', () => { renderCases(); $('cases').showModal(); });
$('close-cases').addEventListener('click', () => $('cases').close());
$('cases').addEventListener('click', e => { if (e.target === $('cases')) $('cases').close(); });
$('new-case').addEventListener('submit', e => {
  e.preventDefault();
  const c = blankCase($('new-name').value.trim() || `Case ${state.cases.length + 1}`);
  state.cases.push(c);
  $('new-name').value = '';
  openCase(c.id);
  go('lookup');
});

/* ---------- Page ---------- */

function go(view) {
  const changed = document.body.dataset.view !== view;
  document.body.dataset.view = view;
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.go === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if (changed) scrollTo(0, 0);
}
document.querySelector('nav').addEventListener('click', e => {
  const view = e.target.closest('button')?.dataset.go;
  if (view) go(view);
});

function render() {
  renderCasebook();
  if (shown) renderClue();
  if ($('cases').open) renderCases();
}

async function fetchClues() {
  try {
    const res = await fetch('./clues.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    clues = await res.json();
    repeats = repeatedClues(clues);
    hint();
    render();
  } catch (err) {
    console.error('Could not load the clue book', err);
    hint("Couldn't load the clue book. Check your connection; it will keep trying.");
    setTimeout(fetchClues, 4000);
  }
}

$('case-name').textContent = current().name;
go('lookup');
fetchClues();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
