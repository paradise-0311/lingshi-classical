'use strict';

const $ = selector => document.querySelector(selector);
const books = ['七上', '七下', '八上', '八下', '九上', '九下'];
const longBook = b => b[0] + '年级' + b[1] + '册';
const bookTitle = t => t.startsWith('《') ? t : '《' + t + '》';
const HOME = '文言词语学习中心 · 领世文学';
const state = {kind: '全部', limit: 24, focus: '', top: 0};
const cache = new Map();
let version, words, works, results, routeId = 0, loading = false;
const input = $('#query');
const book = $('#book');

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(text, action, className) {
  const el = node('button', className, text);
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}

function badge(kind) {
  return node('span', kind === '实词' ? 'tag' : 'tag virtual', kind);
}

function notice(target, text, action, label = '重新加载') {
  const box = node('div', 'notice');
  box.setAttribute('role', 'status');
  box.append(node('p', '', text));
  if (action) box.append(button(label, action, 'outline'));
  target.replaceChildren(box);
}

function check(ok) {
  if (!ok) throw new Error('数据版本或格式不一致，请重新加载。');
}

async function getData(file, expected) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let data;
  try {
    const response = await fetch(file + (expected ? '?v=' + expected : ''), {
      mode: 'same-origin', redirect: 'error', credentials: 'omit',
      cache: 'no-cache', signal: controller.signal
    });
    if (!response.ok) throw new Error();
    data = await response.json();
  } catch {
    throw new Error('暂时无法读取学习资料，请稍后重试。');
  } finally {
    clearTimeout(timer);
  }
  check(data && (!expected || data.version === expected));
  return data;
}

const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\s《》〈〉“”‘’，,。！？；、：.?!;:]/g, '');
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/v/g, 'u');
const collator = new Intl.Collator('zh-CN');
const allIds = w => w.labels.map((_, i) => i);
const subset = (values, ids, sep) => [...new Set(ids.map(i => values[i]))].join(sep);

function search() {
  const q = norm(input.value);
  const exact = q && words.some(w => norm(w.term) === q);
  // Some works begin with their title. A pasted sentence retains its final stop.
  const sentenceQuery = /[。！？!?][”’]*$/.test(input.value.trim());
  const byTitle = !sentenceQuery && !exact && q && works.some(w => norm(w.title) === q);
  const reading = /^[a-züāáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ]+$/.test(q);
  const tonal = /[^a-zü]/.test(q);
  const rows = [];
  for (const w of words) {
    if (state.kind !== '全部' && w.kind !== state.kind) continue;
    const entries = w.refs.filter(ref => !book.value || ref.work.book === book.value);
    if (book.value && !entries.length) continue;
    const allowed = book.value ? [...new Set(entries.flatMap(x => x.senses))] : allIds(w);
    const matchWord = norm(w.term) === q;
    const alias = w.aliases.some(a => norm(a) === q);
    const sounds = reading ? allowed.filter(i => tonal
      ? norm(w.readings[i]).includes(q) : plain(norm(w.readings[i])).includes(plain(q))) : [];
    const meanings = allowed.filter(i => w.gloss[i].some(x => x.includes(q)));
    const hits = entries.filter(x => byTitle ? x.title === q :
      (!sentenceQuery && q.length > 1 && x.title.includes(q)) || x.line.includes(q));
    let rank = 0, senses = allowed, refs = book.value ? entries : null;
    if (q) {
      if (byTitle) {
        if (!hits.length) continue;
        refs = hits;
        senses = [...new Set(hits.flatMap(x => x.senses))];
      } else if (sounds.length) {
        rank = sounds.some(i => plain(norm(w.readings[i])) === plain(q)) ? 1 : 2;
        senses = sounds;
      } else if (matchWord || alias || norm(w.term).includes(q)
          || w.aliases.some(a => norm(a).includes(q))) {
        rank = matchWord ? 0 : alias ? 1 : 2;
      } else if (exact) {
        continue;
      } else if (meanings.length) {
        rank = 3;
        senses = meanings;
      } else if (hits.length) {
        rank = 4;
        refs = hits;
        senses = [...new Set(hits.flatMap(x => x.senses))];
      } else continue;
    }
    senses.sort((a, b) => a - b);
    rows.push({w, rank, senses, refs});
  }
  return rows.sort((a, b) => a.rank - b.rank || collator.compare(a.w.term, b.w.term));
}

function card({w, senses}) {
  const el = node('a', 'card');
  el.href = '#word/' + w.id;
  el.id = w.id;
  const top = node('div', 'headword');
  top.append(node('strong', '', w.term), node('span', 'pinyin', subset(w.readings, senses, ' / ')), badge(w.kind));
  const sub = node('div', 'summary');
  check(senses.length > 0);
  sub.append(node('span', 'pos', subset(w.pos, senses, '、')),
    node('span', 'gloss', senses.map(i => w.labels[i]).join('；')));
  el.append(top, sub);
  el.addEventListener('click', () => {
    state.focus = w.id;
    state.top = window.scrollY;
    history.replaceState({list: true, filters: listState()}, '');
  });
  return el;
}

function renderList(more = false) {
  $('#clear').hidden = !input.value;
  if (!words) return;
  if (!more) state.limit = 24;
  results = search();
  $('#count').textContent = '共 ' + results.length + ' 个词条';
  const area = $('#results');
  if (!results.length) {
    notice(area, '没有找到匹配的词语，请换个关键词或调整筛选。', reset, '清除所有筛选');
    return;
  }
  const grid = node('div', 'grid');
  grid.append(...results.slice(0, state.limit).map(card));
  area.replaceChildren(grid);
  if (more) grid.children[state.limit - 24]?.focus();
  if (results.length > state.limit) {
    area.append(button('查看更多词条', () => {
      state.limit += 24;
      renderList(true);
    }, 'outline more'));
  }
}

function setKind(value) {
  state.kind = value;
  for (const b of document.querySelectorAll('#kinds button')) {
    b.setAttribute('aria-pressed', String(value === b.textContent));
  }
  renderList();
}

function choose(text) {
  input.value = text;
  if (!$('#reader').hidden) {
    history.replaceState(null, '', location.pathname + location.search);
    state.focus = '';
    state.top = 0;
    route();
  }
  renderList();
  input.focus();
  window.scrollTo(0, 0);
}

function reset() {
  book.value = '';
  setKind('全部');
  choose('');
}

function catalog() {
  $('#titles').replaceChildren();
  for (const grade of books) {
    const group = node('section');
    group.append(node('h3', '', longBook(grade)));
    for (const work of works.filter(w => w.book === grade)) {
      group.append(button(work.title, () => {
        $('#picker').close();
        book.value = grade;
        setKind('全部');
        choose(work.title);
      }));
    }
    $('#titles').append(group);
  }
  $('#catalog').disabled = false;
}

// Both indexes and every target span use the same final UTF-16 string.
function quote(text, links) {
  const p = node('p', 'quote');
  const spans = links.flatMap(link => link.targetSpans.map(([start, end]) =>
    ({start, end, sense: link.sense}))).sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const {start, end, sense} of spans) {
    check(cursor <= start && start < end && end <= text.length);
    const mark = node('mark', '', text.slice(start, end));
    mark.dataset.sense = sense;
    p.append(text.slice(cursor, start), mark);
    cursor = end;
  }
  p.append(text.slice(cursor));
  return p;
}

function example(item, links, data, term) {
  const row = node('li', 'example');
  const work = works[item.work];
  row.append(node('div', 'source', bookTitle(work.title) + ' · ' + longBook(work.book)),
    quote(item.sentence, links));
  const captions = new Map();
  for (const {sense, targetSpans, gloss} of links) {
    const key = JSON.stringify([sense, gloss]);
    if (!captions.has(key)) captions.set(key, {sense, gloss, positions: []});
    const {positions} = captions.get(key);
    for (const [start] of targetSpans) {
      positions.push(item.sentence.slice(0, start).split(term).length);
    }
  }
  for (const {sense, gloss, positions} of captions.values()) {
    const name = data.senses[sense].name;
    const number = item.sentence.split(term).length > 2
      ? '第 ' + positions.join('、') + ' 个“' + term + '” · ' : '';
    row.append(node('p', 'mapping', number + name));
    if (gloss && gloss !== name) row.append(node('p', 'context', '语境理解　' + gloss));
  }
  return row;
}

function renderDetail(data, {w, refs, senses}) {
  const area = $('#content');
  const virtual = w.kind === '虚词';
  const heading = node('div', 'headword');
  heading.append(node('h1', '', w.term), node('span', 'pinyin', subset(w.readings, senses, ' / ')), badge(w.kind));
  area.replaceChildren(heading);
  document.title = w.term + ' · ' + HOME;
  check(data.senses.length > 0 && data.examples.length > 0);
  area.append(node('p', 'parts', subset(w.pos, senses, '、')));
  const available = refs ? data.examples.filter(e =>
    refs.some(r => r.number === e.work && r.text === e.sentence)) : data.examples;
  const scoped = refs || senses.length < data.senses.length;
  if (scoped) {
    const line = node('div', 'scope');
    const desc = input.value.trim() || longBook(book.value);
    line.append(node('span', '', '当前范围 · ' + desc),
      button('查看完整词条', () => {
        renderDetail(data, {w, refs: null, senses: allIds(w)});
        area.focus();
      }));
    area.append(line);
  }
  const concepts = node('section', 'concepts');
  concepts.append(node('h2', '', virtual ? '标准用法' : '标准义项'));
  const examples = node('section', 'examples');
  const examplesTitle = node('h2', '', '教材例句');
  examplesTitle.setAttribute('aria-live', 'polite');
  const list = node('ol');
  const more = button('查看更多例句', () => showExamples(limit + 12), 'outline more');
  examples.append(examplesTitle, list, more);
  let filter = null, limit;
  const choices = [];
  for (const i of senses) {
    const sense = data.senses[i];
    const line = button('', () => {
      filter = filter === i ? null : i;
      showExamples(12);
    }, 'concept');
    const main = node('span', 'concept-name');
    main.append(node('span', 'number', String(choices.length + 1).padStart(2, '0')),
      node('strong', '', sense.name), node('span', 'meta', sense.reading + ' · ' + sense.pos));
    line.append(main);
    if (virtual) {
      const notes = [...new Set([sense.standardUsage, sense.grammarFunction])];
      line.append(node('span', 'note', '语法功能　' + notes.join('；')));
      if (sense.condition) line.append(node('span', 'note', '适用条件　' + sense.condition));
    } else if (sense.special) line.append(node('span', 'note', sense.special));
    choices.push([i, line]);
    concepts.append(line);
  }
  if (choices.length > 1) {
    concepts.querySelector('h2').append(node('span', 'hint', '点选可筛选例句'));
  } else choices[0][1].disabled = true;

  function showExamples(n) {
    limit = n;
    for (const [i, el] of choices) el.setAttribute('aria-pressed', String(i === filter));
    const selected = [];
    for (const e of available) {
      const links = e.links.filter(l => filter === null ? senses.includes(l.sense) : filter === l.sense);
      if (links.length) selected.push([e, links]);
    }
    list.replaceChildren(...selected.slice(0, n).map(([e, links]) => example(e, links, data, w.term)));
    examplesTitle.replaceChildren('教材例句', node('span', 'hint', selected.length + ' 句'));
    if (filter !== null) {
      examplesTitle.append(button('显示全部例句', () => {
        filter = null;
        showExamples(12);
        choices[0][1].focus();
      }, 'restore'));
    }
    if (!selected.length) list.append(node('li', 'muted', '当前筛选范围没有匹配的例句。'));
    more.hidden = selected.length <= n;
    if (n > 12) {
      const first = list.children[n - 12];
      first.tabIndex = -1;
      first.focus();
    }
  }

  showExamples(12);
  area.append(concepts, examples);
}

function listState() {
  return {...state, query: input.value, book: book.value};
}

// Store filters only in this tab's history entry, including across a detail reload.
function restoreList() {
  const f = history.state?.filters;
  if (!f) return;
  book.value = f.book;
  input.value = f.query;
  setKind(f.kind);
  state.focus = f.focus;
  state.top = f.top;
  if (f.limit > state.limit) {
    state.limit = f.limit;
    renderList(true);
  }
}

async function route() {
  const request = ++routeId;
  const id = location.hash.match(/^#word\/([cf][a-f0-9]{12})$/)?.[1];
  const detail = location.hash.startsWith('#word/');
  $('#home').hidden = detail;
  $('#reader').hidden = !detail;
  if (!detail) {
    document.title = HOME;
    if (words && history.state?.list) restoreList();
    if (state.focus) {
      document.getElementById(state.focus)?.focus({preventScroll: true});
      window.scrollTo(0, state.top);
    }
    return;
  }
  if (words && id === state.focus && !history.state?.filters) {
    history.replaceState({filters: listState()}, '');
  }
  window.scrollTo(0, 0);
  const area = $('#content');
  notice(area, '正在加载词条…');
  area.focus({preventScroll: true});
  if (!words) return;
  const w = words.find(x => x.id === id);
  if (!w) return notice(area, '没有找到这个词条，请返回列表重新查找。');
  try {
    const d = cache.get(id) || await getData('data/details/' + id + '.json', version);
    if (routeId !== request) return;
    const forms = new Set(w.kind === '虚词' ? [w.term] : [w.term, ...w.aliases]);
    check(d.id === id && Array.isArray(d.senses) && d.senses.length > 0 &&
      d.senses.length === w.labels.length && Array.isArray(d.examples) && d.examples.length > 0 &&
      d.examples.length === w.refs.length &&
      d.examples.every(e => works[e.work] && e.links?.length &&
        w.refs.some(r => r.number === e.work && r.text === e.sentence &&
          r.senses.every(i => e.links.some(l => l.sense === i)) &&
          e.links.every(l => r.senses.includes(l.sense))) &&
        e.links.every(l => Number.isInteger(l.sense) && l.sense >= 0 &&
          l.sense < d.senses.length && Array.isArray(l.targetSpans) && l.targetSpans.length > 0 &&
          l.targetSpans.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b) &&
            0 <= a && a < b && b <= e.sentence.length && forms.has(e.sentence.slice(a, b))))) &&
      d.senses.every((s, i) => s.name === w.labels[i] && d.examples.some(e => e.links.some(l => l.sense === i))));
    renderDetail(d, results.find(r => r.w === w) || {w, refs: null, senses: allIds(w)});
    cache.set(id, d);
    area.focus({preventScroll: true});
  } catch (error) {
    if (routeId === request) notice(area, error.message, init);
  }
}

async function init() {
  if (loading) return;
  loading = true;
  const area = $('#results');
  notice(area, '正在加载词语…');
  if (!$('#reader').hidden) notice($('#content'), '正在重新加载…');
  $('#catalog').disabled = true;
  words = null;
  cache.clear();
  try {
    const m = await getData('data/manifest.json');
    check(m.schema === 2 && /^[a-f0-9]{20}$/.test(m.version)
      && m.index === 'index.json' && m.textbooks === 'textbook-index.json'
      && Object.keys(m).sort().join(',') === 'index,schema,textbooks,version');
    version = m.version;
    const [idx, booksIndex] = await Promise.all([
      getData('data/' + m.index, version), getData('data/' + m.textbooks, version)
    ]);
    check(Array.isArray(idx.words) && idx.words.length && Array.isArray(booksIndex.works) && booksIndex.works.length);
    words = idx.words;
    works = booksIndex.works;
    const byId = new Map();
    for (const w of words) {
      check(/^[cf][a-f0-9]{12}$/.test(w.id) && !byId.has(w.id) && w.labels?.length);
      w.refs = [];
      w.gloss = w.labels.map((name, i) => [name, ...w.keywords[i]].map(norm));
      byId.set(w.id, w);
    }
    works.forEach((work, number) => {
      const title = norm(work.title);
      for (const {text, matches} of work.lines) {
        const line = norm(text);
        for (const [id, senses] of Object.entries(matches)) {
          check(byId.has(id) && senses.length && senses.every(i => byId.get(id).labels[i]));
          byId.get(id).refs.push({number, work, title, line, text, senses});
        }
      }
    });
    catalog();
    if (history.state?.filters) restoreList();
    else renderList();
    await route();
  } catch (error) {
    words = null;
    $('#count').textContent = '';
    const message = error instanceof TypeError ? '索引格式不正确，请检查学习资料。' : error.message;
    for (const target of [area, $('#content')]) notice(target, message, init);
  } finally {
    loading = false;
  }
}

history.scrollRestoration = 'manual';
for (const b of books) book.add(new Option(longBook(b), b));
book.addEventListener('change', () => renderList());
input.addEventListener('input', () => renderList());
$('#clear').addEventListener('click', () => choose(''));
$('#search').addEventListener('submit', event => {
  event.preventDefault();
  renderList();
  $('#results').focus();
});
for (const el of document.querySelectorAll('#kinds button')) {
  el.addEventListener('click', () => setKind(el.textContent));
}
for (const el of document.querySelectorAll('.try button')) {
  el.addEventListener('click', () => choose(el.textContent));
}
$('#catalog').addEventListener('click', () => $('#picker').showModal());
$('#start-quiz').addEventListener('click', () => {
  if ($('#reader').hidden && words) history.replaceState({list: true, filters: listState()}, '');
  location.assign('quiz.html');
});
$('#close').addEventListener('click', () => $('#picker').close());
$('#back').addEventListener('click', () => {
  if (history.state?.filters && !history.state.list) history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    route();
    input.focus();
  }
});
window.addEventListener('hashchange', route);
init();
