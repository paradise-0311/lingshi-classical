'use strict';

const $ = selector => document.querySelector(selector);
const books = ['七上', '七下', '八上', '八下', '九上', '九下'];
const longBook = b => b[0] + '年级' + b[1] + '册';
const bookTitle = t => t.startsWith('《') ? t : '《' + t + '》';
const HOME = '文言词语学习中心 · 领世文学';
const state = {kind: '全部', limit: 24, focus: '', top: 0};
const cache = new Map();
const byTerm = new Map();
let version, words, works, results, routeId = 0, loading = false;
const input = $('#query');
const book = $('#book');
const resultPanel = $('#matches');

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
const unique = items => [...new Set(items)];

// Reviewed translation / grammar pairs. Keep source IDs and sense indexes intact.
// Match the labels as well as the word, so a new use isn't silently folded in.
const pairs = new Map([
  ['且', ['将要', '表将要']],
  ['乃', ['才', '表时间限止']],
  ['但', ['只，只是', '表范围限止']],
  ['偕', ['一起、一同', '表共同']],
  ['复', ['又，再', '表重复']],
  ['尝', ['曾经', '表时间']],
  ['尤', ['格外、尤其', '表程度']],
  ['既', ['已经', '表已然']],
  ['甚', ['很，非常', '表程度']],
  ['盖', ['大概', '表推测']],
  ['自', ['自己', '反身代词']],
  ['辄', ['总是，就（每次便）', '表频率']]
]);

function entry(rows, lesson = null) {
  const term = rows[0].w.term;
  const family = byTerm.get(term);
  rows = [...rows].sort((a, b) => Number(a.w.kind === '虚词') - Number(b.w.kind === '虚词'));
  const groups = [];
  const pair = pairs.get(term);
  for (const {w, senses, refs} of rows) {
    for (const i of senses) {
      const name = w.labels[i], reading = w.readings[i];
      // 盖 carries the usage in its POS field as well as its grammar record.
      const pos = w.pos[i];
      const paired = pair && pair[w.kind === '实词' ? 0 : 1] === name;
      const match = paired && groups.find(g => g.name === pair[0] &&
        g.reading === reading && g.pos.replace('（' + pair[1] + '）', '') === pos &&
        g.members[0].w.kind !== w.kind);
      const group = match || {name, reading, pos, members: []};
      if (match) group.pos = pos;
      group.members.push({w, i, refs});
      if (!match) groups.push(group);
    }
  }
  if (lesson) {
    // Take the earliest reviewed occurrence among the visible senses, never
    // the first substring (e.g. 徐 in the name 徐厉 is not 徐 in 徐行).
    for (const group of groups) {
      group.position = Math.min(...group.members.map(({w, i}) => lesson.first[w.id][i]));
    }
    groups.sort((a, b) => a.position - b.position);
  }
  const readings = unique(groups.map(g => g.reading));
  if (!lesson) groups.sort((a, b) => readings.indexOf(a.reading) - readings.indexOf(b.reading));
  return {term, id: family[0].id, rows, groups, readings, lesson};
}

function fullEntry(term) {
  return entry(byTerm.get(term).map(w => ({w, senses: allIds(w), refs: null})));
}

function heading(tag, {term, readings, rows}) {
  const top = node('div', 'headword');
  const tags = node('span', 'tags');
  tags.append(...unique(rows.map(r => r.w.kind)).map(badge));
  top.append(node(tag, '', term), node('span', 'pinyin', readings.join(' / ')), tags);
  return top;
}

function label(group) {
  if (group.members.length === 1) return group.name;
  const usage = group.members[1].w.labels[group.members[1].i];
  if (group.name.endsWith('）')) return group.name.slice(0, -1) + '，' + usage + '）';
  return usage === '表' + group.name ? group.name : group.name + '（' + usage + '）';
}

function search() {
  const q = norm(input.value);
  const exact = q && words.some(w => norm(w.term) === q);
  // Some works begin with their title. A pasted sentence retains its final stop.
  const sentenceQuery = /[。！？!?][”’]*$/.test(input.value.trim());
  const lesson = !sentenceQuery && !exact && q ? works.find(w => norm(w.title) === q) : null;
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
    const hits = entries.filter(x => lesson ? x.work === lesson :
      (!sentenceQuery && q.length > 1 && x.title.includes(q)) || x.line.includes(q));
    let rank = 0, senses = allowed, refs = book.value ? entries : null;
    if (q) {
      if (lesson) {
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
  // Filter each original record first. Otherwise a matching lesson or reading
  // could bring unrelated examples from the other part of speech into scope.
  const matches = new Map();
  for (const row of rows) {
    const term = row.w.term;
    if (!matches.has(term)) matches.set(term, {rank: row.rank, rows: []});
    const hit = matches.get(term);
    hit.rank = Math.min(hit.rank, row.rank);
    hit.rows.push(row);
  }
  const items = [...matches.values()].map(hit => {
    const item = entry(hit.rows, lesson);
    item.rank = lesson ? item.groups[0].position : hit.rank;
    return item;
  });
  // At the same starting character show the whole phrase first (以为, 以).
  return items.sort((a, b) => a.rank - b.rank ||
    (lesson ? b.term.length - a.term.length : 0) || collator.compare(a.term, b.term));
}

function card(item) {
  const {id, groups} = item;
  const el = node('a', 'card');
  el.href = '#word/' + id;
  el.id = id;
  const sub = node('div', 'summary');
  const pos = unique(groups.map(g => g.pos));
  const preview = groups.length === 1 ? [label(groups[0])] : groups.map(g => g.name);
  const limit = preview.slice(0, 3).join('；').length > 17 ? 2 : 3;
  if (pos.length === 1) sub.append(node('span', 'pos', pos[0]));
  sub.append(node('span', 'gloss', preview.slice(0, limit).join('；')));
  if (preview.length > limit) sub.append(node('span', 'extra', '另有 ' + (preview.length - limit) + ' 项'));
  el.append(heading('strong', item), sub);
  el.addEventListener('click', () => {
    state.focus = id;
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
  const order = results[0]?.lesson ? '按课文顺序 · ' : '';
  $('#count').textContent = order + '共 ' + results.length + ' 个词语';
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
    area.append(button('查看更多词语', () => {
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
  updateMatchesVisibility();
  if (!$('#reader').hidden) {
    history.replaceState(null, '', location.pathname + location.search);
    state.focus = '';
    state.top = 0;
    route();
  }
  renderList();
  if (text) $('#results').focus({preventScroll: true});
  else input.focus();
  window.scrollTo(0, 0);
}

function reset() {
  book.value = '';
  setKind('全部');
  choose('');
  resultPanel.hidden = false;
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
  $('#study-lesson').disabled = false;
}

// A position in a specific work and sentence is the unit of deduplication.
// One sentence can legitimately have two different uses of the same word.
function collectExamples(item, details) {
  const sentences = new Map();
  const groups = item.groups.map(g => ({...g, examples: [], notes: new Set()}));
  for (const group of groups) {
    for (const {w, i, refs} of group.members) {
      const data = details.get(w.id), sense = data.senses[i];
      const notes = [sense.special, sense.standardUsage, sense.grammarFunction, sense.condition];
      if (item.term === '乃' && sense.name === '表顺承') notes.push('常译为“于是”或“就”');
      for (const note of notes) {
        if (note && !label(group).includes(note)) group.notes.add(note);
      }
      for (const e of data.examples) {
        if (refs && !refs.some(r => r.number === e.work && r.text === e.sentence && r.senses.includes(i))) continue;
        for (const link of e.links) {
          if (link.sense !== i) continue;
          const key = JSON.stringify([e.work, e.sentence]);
          if (!sentences.has(key)) sentences.set(key, {work: e.work, text: e.sentence, spans: new Map()});
          const {spans} = sentences.get(key);
          for (const [start, end] of link.targetSpans) {
            if (!spans.has(start)) spans.set(start, {start, end, uses: []});
            const span = spans.get(start);
            check(span.end === end);
            span.uses.push({group, kind: w.kind, name: sense.name, gloss: link.gloss});
          }
        }
      }
    }
  }
  for (const {work, text, spans} of sentences.values()) {
    const byGroup = new Map();
    for (const span of [...spans.values()].sort((a, b) => a.start - b.start)) {
      // “亚夫乃传言开壁门” and two adjectival uses of 甚 have a separate
      // grammatical annotation. Keep it beside the translation, only once.
      const main = span.uses.find(u => u.kind === '实词') || span.uses[0];
      if (!byGroup.has(main.group)) byGroup.set(main.group, []);
      const notes = [];
      if (main.gloss && main.gloss !== main.name) notes.push(main.gloss);
      for (const u of span.uses) {
        if (u.group !== main.group) {
          notes.push(item.term === '乃' && u.name === '表顺承' ? '这里译为“才”，也表顺承' : u.name);
        }
      }
      byGroup.get(main.group).push({...span, notes});
    }
    for (const [group, marks] of byGroup) group.examples.push({work, text, marks});
  }
  const visible = groups.filter(g => g.examples.length);
  if (item.lesson) {
    const at = e => item.lesson.starts.get(e.text) + e.marks[0].start;
    for (const g of visible) g.examples.sort((a, b) => at(a) - at(b));
    visible.sort((a, b) => at(a.examples[0]) - at(b.examples[0]));
  }
  return visible;
}

function example({work, text, marks}, term) {
  const row = node('li', 'example');
  const source = works[work];
  const p = node('p', 'quote');
  const foot = node('div', 'source', bookTitle(source.title) + ' · ' + source.book);
  const first = marks[0].start, last = marks[marks.length - 1].end;
  // Only shorten long paragraphs at sentence boundaries, retaining every
  // highlighted occurrence. Offsets always refer to the unmodified original.
  const stops = /[。！？；][”’」』]*/g;
  let from = 0, to = text.length;
  if (text.length > 70) {
    for (const stop of text.matchAll(stops)) {
      const end = stop.index + stop[0].length;
      if (end <= first) from = end;
      if (end >= last) { to = end; break; }
    }
    if (from < 8) from = 0;
    if (to > text.length - 8) to = text.length;
  }
  function show(full) {
    let cursor = full ? 0 : from;
    p.replaceChildren(cursor ? '……' : '');
    for (const {start, end} of marks) {
      check(cursor <= start && start < end && end <= text.length);
      p.append(text.slice(cursor, start), node('mark', '', text.slice(start, end)));
      cursor = end;
    }
    p.append(text.slice(cursor, full ? text.length : to), !full && to < text.length ? '……' : '');
  }
  show(false);
  if (from || to !== text.length) {
    const toggle = button('展开原句', () => {
      const full = toggle.getAttribute('aria-expanded') === 'false';
      show(full);
      toggle.setAttribute('aria-expanded', String(full));
      toggle.textContent = full ? '收起原句' : '展开原句';
    }, 'restore');
    toggle.setAttribute('aria-expanded', 'false');
    foot.append(toggle);
  }
  row.append(p);
  const captions = new Map();
  for (const {start, notes} of marks) {
    const key = notes.join('，');
    if (!captions.has(key)) captions.set(key, []);
    captions.get(key).push(text.slice(0, start).split(term).length);
  }
  const multiple = text.split(term).length > 2;
  for (const [note, positions] of captions) {
    const prefix = multiple ? '第 ' + positions.join('、') + ' 个“' + term + '”' : '';
    if (note || prefix) row.append(node('p', 'context',
      [prefix, note && '语境理解　' + note].filter(Boolean).join(' · ')));
  }
  row.append(foot);
  return row;
}

function renderSense(group, number, item) {
  const section = node('section', 'sense');
  const title = node('h2', 'concept-name');
  const meta = item.readings.length > 1 ? group.reading + ' · ' + group.pos : group.pos;
  title.append(node('span', 'number', number), node('strong', '', label(group)),
    node('span', 'meta', meta), node('span', 'hint', group.examples.length + ' 句'));
  title.tabIndex = -1;
  section.append(title);
  if (group.notes.size) section.append(node('p', 'note', [...group.notes].join('，')));
  const list = node('ol', 'examples');
  list.append(...group.examples.slice(0, 2).map(e => example(e, item.term)));
  section.append(list);
  const more = group.examples.length - 2;
  if (more > 0) {
    const openText = '展开其余 ' + more + ' 句';
    const toggle = button(openText, () => {
      const expand = toggle.getAttribute('aria-expanded') === 'false';
      if (expand) {
        if (list.children.length === 2) {
          list.append(...group.examples.slice(2).map(e => example(e, item.term)));
        }
        for (const row of [...list.children].slice(2)) row.hidden = false;
        list.children[2].tabIndex = -1;
        list.children[2].focus({preventScroll: true});
        list.children[2].scrollIntoView({block: 'nearest'});
      } else {
        for (const row of [...list.children].slice(2)) row.hidden = true;
        toggle.scrollIntoView({block: 'nearest'});
      }
      toggle.setAttribute('aria-expanded', String(expand));
      toggle.textContent = expand ? '收起例句' : openText;
    }, 'expand');
    toggle.setAttribute('aria-expanded', 'false');
    section.append(toggle);
  }
  return section;
}

function renderDetail(item, details) {
  const area = $('#content');
  const groups = collectExamples(item, details);
  check(groups.length > 0);
  document.title = item.term + ' · ' + HOME;
  area.replaceChildren(heading('h1', item));
  const scoped = item.rows.length < byTerm.get(item.term).length ||
    item.rows.some(({w, refs, senses}) => refs || senses.length < w.labels.length);
  if (scoped) {
    const line = node('div', 'scope');
    const filters = [state.kind === '全部' ? '' : state.kind, book.value, input.value.trim()];
    line.append(node('span', '', '当前范围 · ' + filters.filter(Boolean).join(' · ')),
      button('查看完整词条', () => route(true)));
    area.append(line);
  }
  const nav = node('nav', 'sense-nav');
  nav.setAttribute('aria-label', '跳转到义项');
  if (groups.length >= 4) area.append(nav);
  groups.forEach((group, i) => {
    const number = String(i + 1).padStart(2, '0');
    const section = renderSense(group, number, item);
    if (groups.length >= 4) {
      nav.append(button(number + ' ' + group.name, () => {
        section.firstChild.focus({preventScroll: true});
        section.scrollIntoView({block: 'start'});
      }));
    }
    area.append(section);
  });
}

function listState() {
  return {...state, query: input.value, book: book.value, expanded: !resultPanel.hidden};
}

// Store filters only in this tab's history entry, including across a detail reload.
function restoreList() {
  const f = history.state?.filters;
  if (!f) return;
  resultPanel.hidden = f.expanded === false;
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

async function loadDetail(w) {
  const {id} = w;
  if (cache.has(id)) return cache.get(id);
  const d = await getData('data/details/' + id + '.json', version);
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
  if (d.version === version) cache.set(id, d);
  return d;
}

async function route(full = false) {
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
    // Either original ID (including links from the quiz) opens the same word.
    const scoped = !full && history.state?.filters && results.find(r => r.term === w.term);
    const item = scoped || fullEntry(w.term);
    const records = await Promise.all(item.rows.map(r => loadDetail(r.w)));
    if (routeId !== request) return;
    renderDetail(item, new Map(records.map(d => [d.id, d])));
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
  $('#study-lesson').disabled = true;
  words = null;
  cache.clear();
  byTerm.clear();
  try {
    const m = await getData('data/manifest.json');
    check(m.schema === 2 && /^[a-f0-9]{20}$/.test(m.version)
      && m.index === 'index.json' && m.textbooks === 'textbook-index.json'
      && Object.keys(m).sort().join(',') === 'index,schema,textbooks,version');
    version = m.version;
    const [idx, booksIndex, order] = await Promise.all([
      getData('data/' + m.index, version), getData('data/' + m.textbooks, version),
      getData('data/lesson-order.json', version)
    ]);
    check(Array.isArray(idx.words) && idx.words.length && Array.isArray(booksIndex.works) && booksIndex.works.length);
    words = idx.words;
    works = booksIndex.works;
    check(order.works?.length === works.length);
    const byId = new Map();
    for (const w of words) {
      check(/^[cf][a-f0-9]{12}$/.test(w.id) && !byId.has(w.id) && w.labels?.length);
      w.refs = [];
      w.gloss = w.labels.map((name, i) => [name, ...w.keywords[i]].map(norm));
      byId.set(w.id, w);
      if (!byTerm.has(w.term)) byTerm.set(w.term, []);
      byTerm.get(w.term).push(w);
    }
    works.forEach((work, number) => {
      const title = norm(work.title);
      const positions = order.works[number];
      check(positions.title === work.title && positions.starts?.length === work.lines.length);
      work.first = positions.first;
      work.starts = new Map(work.lines.map(({text}, i) => [text, positions.starts[i]]));
      for (const {text, matches} of work.lines) {
        const line = norm(text);
        check(Number.isInteger(work.starts.get(text)) && work.starts.get(text) >= 0);
        for (const [id, senses] of Object.entries(matches)) {
          check(byId.has(id) && senses.length && senses.every(i => byId.get(id).labels[i] &&
            Number.isInteger(work.first[id]?.[i]) && work.first[id][i] >= 0));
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
    resultPanel.hidden = false;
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
function updateMatchesVisibility() {
  resultPanel.hidden = !input.value && !book.value && state.kind === '全部';
}
input.addEventListener('input', () => {
  updateMatchesVisibility();
  renderList();
});
$('#clear').addEventListener('click', () => choose(''));
$('#search').addEventListener('submit', event => {
  event.preventDefault();
  resultPanel.hidden = false;
  if (!input.value.trim()) {
    input.value = '';
    book.value = '';
    setKind('全部');
  } else renderList();
  $('#results').focus({preventScroll: true});
  resultPanel.scrollIntoView({block: 'start'});
});
for (const el of document.querySelectorAll('#kinds button')) {
  el.addEventListener('click', () => setKind(el.textContent));
}
for (const el of document.querySelectorAll('.try button')) {
  el.addEventListener('click', () => choose(el.textContent));
}
function openCatalog() {
  $('#picker').showModal();
}
function startQuiz() {
  if ($('#reader').hidden && words) history.replaceState({list: true, filters: listState()}, '');
  location.assign('quiz.html');
}
$('#catalog').addEventListener('click', openCatalog);
$('#study-lesson').addEventListener('click', openCatalog);
$('#start-quiz').addEventListener('click', startQuiz);
$('#study-quiz').addEventListener('click', startQuiz);
$('#close').addEventListener('click', () => $('#picker').close());
$('#back').addEventListener('click', () => {
  if (history.state?.filters && !history.state.list) history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    route();
    input.focus();
  }
});
window.addEventListener('hashchange', () => route());
init();
