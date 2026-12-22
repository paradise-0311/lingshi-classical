// ID、署名和课号来自 reading.html 同一份篇目数据。
const readingLessons = {
  "咏雪": ["xue","南朝宋 · 刘义庆","第8课"],
  "陈太丘与友期行": ["w02","南朝宋 · 刘义庆","第8课"],
  "《论语》十二章": ["w03","先秦 · 孔子弟子及再传弟子","第12课"],
  "诫子书": ["w04","三国蜀汉 · 诸葛亮","第16课"],
  "狼": ["lang","清 · 蒲松龄","第20课"],
  "穿井得一人": ["w06","战国 · 《吕氏春秋》","第24课"],
  "杞人忧天": ["w07","先秦 · 《列子》","第24课"],
  "孙权劝学": ["w08","北宋 · 司马光","第4课"],
  "卖油翁": ["w09","北宋 · 欧阳修","第13课"],
  "陋室铭": ["w10","唐 · 刘禹锡","第17课"],
  "爱莲说": ["w11","北宋 · 周敦颐","第17课"],
  "活板": ["w12","北宋 · 沈括","第25课"],
  "三峡": ["w13","北魏 · 郦道元","第11课"],
  "答谢中书书": ["w14","南朝梁 · 陶弘景","第12课"],
  "记承天寺夜游": ["w15","北宋 · 苏轼","第12课"],
  "与朱元思书": ["w16","南朝梁 · 吴均","第13课"],
  "得道多助，失道寡助": ["w17","战国 · 《孟子》","第23课"],
  "富贵不能淫": ["w18","战国 · 《孟子》","第23课"],
  "生于忧患，死于安乐": ["w19","战国 · 《孟子》","第23课"],
  "愚公移山": ["w20","先秦 · 《列子》","第24课"],
  "周亚夫军细柳": ["w21","西汉 · 司马迁","第25课"],
  "桃花源记": ["w22","东晋 · 陶渊明","第9课"],
  "小石潭记": ["w23","唐 · 柳宗元","第10课"],
  "核舟记": ["w24","明 · 魏学洢","第11课"],
  "北冥有鱼": ["w25","战国 · 《庄子》","第21课"],
  "庄子与惠子游于濠梁之上": ["w26","战国 · 《庄子》","第21课"],
  "虽有嘉肴": ["w27","西汉 · 戴圣编","第22课"],
  "大道之行也": ["w28","西汉 · 戴圣编","第22课"],
  "马说": ["w29","唐 · 韩愈","第23课"],
  "岳阳楼记": ["yue","北宋 · 范仲淹","第11课"],
  "醉翁亭记": ["w31","北宋 · 欧阳修","第12课"],
  "湖心亭看雪": ["w32","明末清初 · 张岱","第13课"],
  "曹刿论战": ["w33","先秦 · 《左传》","第23课"],
  "邹忌讽齐王纳谏": ["w34","西汉 · 刘向编订","第24课"],
  "陈涉世家": ["w35","西汉 · 司马迁","第25课"],
  "出师表": ["w36","三国蜀汉 · 诸葛亮","第26课"],
  "鱼我所欲也": ["w37","战国 · 《孟子》","第9课"],
  "唐雎不辱使命": ["w38","西汉 · 刘向编订","第10课"],
  "送东阳马生序": ["w39","明 · 宋濂","第11课"]
};

import {createLessonCatalog, lastLesson} from './lesson-catalog.js?v=732f0d1f5f69';
import {supplement, wordView, phraseAt, catalogueRefs, viewMatches, detailView} from './study-evidence.js?v=140';
import {brand, homeTitle as HOME} from './product.js?v=142';
import {key} from './growth-store.js?v=697ac2c16129';
import {localDay, targets, catalogue, allowedBooks} from './growth.js?v=842cbba34cc0';
const entryUI=window.czEntry;
let opening=entryUI.opening,mergeOpening;
let warmRecommendations,ensureTask,startSimple,yesterday,reviewLine,checkedData,loadFailure,GrowthStore,localNotice,exitTemporary,loadBank,reviewable;
let runtimeReady=false, preview, navigating=false;
async function getRuntime(){
  if(runtimeReady)return;
  const mod=await window.czRuntime();
  ({warmRecommendations,ensureTask,startSimple,yesterday,reviewLine,loadFailure,GrowthStore,localNotice,exitTemporary,loadBank,reviewable,mergeOpening}=mod);
  runtimeReady=true;
}

brand();
const $ = selector => document.querySelector(selector);
let books, bank, store, volumes, editing = false, shownDay;
const longBook = b => b[0] + '年级' + b[1] + '册';
const bookTitle = t => t.startsWith('《') ? t : '《' + t + '》';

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
  const readings = unique(groups.map(g => g.members[0].w.phrases && phraseAt(g.members[0].w,g.members[0].i) ? g.members[0].w.readings[0] : g.reading));
  if (!lesson) groups.sort((a, b) => (readings.includes(a.reading) ? readings.indexOf(a.reading) : readings.length) - (readings.includes(b.reading) ? readings.indexOf(b.reading) : readings.length));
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
    const phrase = allowed.find(i=>phraseAt(w,i) && norm(phraseAt(w,i).term)===q);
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
       } else if (phrase !== undefined) {
        senses = [phrase];
        rank = 0;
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
    history.replaceState({fromHome:history.state?.fromHome, list:true, filters:listState()}, '');
  });
  return el;
}

function renderList(more = false) {
  $('#clear').hidden = !input.value;
  if (!words) return ensureDirectory();
  if (!more) state.limit = 24;
  results = search();
  if (input.value.trim()) window.czStudy?.('search');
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
  $('#dictionary').scrollIntoView({block:'start'});
}

function reset() {
  book.value = '';
  setKind('全部');
  choose('');
  resultPanel.hidden = false;
}

let chooseVolume;
function catalog() {
  const lessons = works.map(({book, title}) => {
    const [key, , unit] = readingLessons[title];
    return {key, title, unit, book: longBook(book)};
  });
  chooseVolume = createLessonCatalog($('#picker'), lessons, {
    select: item => location.assign('reading.html?from=catalog#' + item.key),
    recent: volume => lastLesson(volume, !!store?.temporary)
  });
  $('#study-lesson').disabled = false;
}

// A position in a specific work and sentence is the unit of deduplication.
// One sentence can legitimately have two different uses of the same word.
function collectExamples(item, details) {
  const sentences = new Map();
  const groups = item.groups.map(g => ({...g, examples: [], exam: [], notes: new Set()}));
  for (const group of groups) {
    for (const {w, i, refs} of group.members) {
      const data = details.get(w.id), sense = data.senses[i];
      const notes = [sense.special, sense.standardUsage, sense.grammarFunction, sense.condition];
      if (item.term === '乃' && sense.name === '表顺承') notes.push('常译为“于是”或“就”');
      for (const note of notes) {
        if (note && !label(group).includes(note)) group.notes.add(note);
      }
      if (!refs && supplement[w.id] === sense.name) group.supplement = true;
      if (!refs) for (const e of data.examExamples) {
        if(e.sense===i) group.exam.push({text:e.sentence, marks:e.targetSpans.map(([start,end])=>({start,end,notes:[e.gloss]})),exam:true});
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
  const visible = groups.filter(g => g.examples.length || g.exam.length || g.supplement);
  if (item.lesson) {
    const at = e => item.lesson.starts.get(e.text) + e.marks[0].start;
    for (const g of visible) g.examples.sort((a, b) => at(a) - at(b));
    visible.sort((a, b) => at(a.examples[0]) - at(b.examples[0]));
  }
  return visible;
}

function example({work, text, marks, exam}, term) {
  const row = node('li', 'example');
  const source = works[work];
  const p = node('p', 'quote');
  const foot = node('div', 'source', exam ? '考题语境' : '教材例句 · ' + bookTitle(source.title) + ' · ' + source.book);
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
    node('span', 'meta', meta), node('span', 'hint', group.examples.length || group.exam.length ? (group.examples.length + group.exam.length) + ' 句' : '补充释义'));
  title.tabIndex = -1;
  section.append(title);
  if (group.notes.size) section.append(node('p', 'note', [...group.notes].join('，')));
  const list = node('ol', 'examples');
  list.append(...group.examples.slice(0, 2).map(e => example(e, item.term)));
  if (group.examples.length) section.append(list);
  if (group.exam.length) {
    const extra = node('ol','examples exam-list');
    extra.append(...group.exam.map(e=>example(e,item.term)));
    section.append(extra);
  }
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
      const target=button('', () => {
        section.firstChild.focus({preventScroll: true});
        section.scrollIntoView({block: 'start'});
      });
      target.append(node('span','index-no',number),node('span','sense-label',group.name));
      nav.append(target);
    }
    area.append(section);
  });

}

function listState() {
  return {...state, query: input.value, book: book.value, dictionary: !resultPanel.hidden, expanded: !resultPanel.hidden};
}

// Store filters only in this tab's history entry, including across a detail reload.
function restoreList() {
  const f = history.state?.filters;
  if (!f?.dictionary) return;
  expandSearch(f.dictionary);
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
  const d = detailView(w, await checkedData('details/' + id), works);
  check(d.version === version);
  const forms = new Set(w.kind === '虚词' ? [w.term] : [w.term, ...w.aliases]);
  check(d.id === id && Array.isArray(d.senses) && d.senses.length > 0 &&
    d.senses.length === w.labels.length && Array.isArray(d.examples) && (d.examples.length > 0 || d.examExamples.length > 0 || Object.hasOwn(supplement,id)) &&
    d.examples.length === w.refs.length &&
    d.examples.every(e => works[e.work] && e.links?.length &&
      w.refs.some(r => r.number === e.work && r.text === e.sentence &&
        r.senses.every(i => e.links.some(l => l.sense === i)) &&
        e.links.every(l => r.senses.includes(l.sense))) &&
      e.links.every(l => Number.isInteger(l.sense) && l.sense >= 0 &&
        l.sense < d.senses.length && Array.isArray(l.targetSpans) && l.targetSpans.length > 0 &&
        l.targetSpans.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b) &&
          0 <= a && a < b && b <= e.sentence.length && (phraseAt(w,l.sense) ? e.sentence.slice(a,b) === phraseAt(w,l.sense).term : forms.has(e.sentence.slice(a, b)))))) &&
    d.senses.every((s, i) => s.name === w.labels[i] && (d.examples.some(e => e.links.some(l => l.sense === i)) || d.examExamples.some(e => e.sense === i) || supplement[id] === s.name)));
  if (d.version === version) cache.set(id, d);
  return d;
}

function browsing() {
  return editing && ((earlySetup&&!store?.data&&!store?.issue) || (store?.data && !store.data.profile && !store.issue && !store.temporary));
}
async function route(full = false) {
  if(opening || inlineDaily)return;
  const guest = browsing();
  if (!guest && (!(store?.data?.profile || preview?.profile) || editing)) return;
  const request = ++routeId;
  const id = location.hash.match(/^#word\/([cf][a-f0-9]{12})$/)?.[1];
  const detail = location.hash.startsWith('#word/');
  if (guest) {
    const search = location.hash === '#search';
    $('#profile').hidden = detail || search;
    $('#dashboard').hidden = true;
    if (!detail && !search) {
      document.title = HOME;
      $('#home').hidden = $('#reader').hidden = true;
      if (!resultPanel.hidden) closeSearch();
      if (location.hash === '#catalog') {
        history.replaceState(null, '', location.pathname + location.search);
        $('#browse-lessons').click();
      }
      return;
    }
  }
  $('#home').hidden = detail;
  $('#reader').hidden = !detail;
  $('#change-profile').hidden = guest || detail;
  if (!detail) {
    if (!guest && resultPanel.hidden) $('#dashboard').hidden = false;
    document.title = HOME;
    if (location.hash !== '#search') {
      if (!resultPanel.hidden) closeSearch();
      return;
    }
    if (words && history.state?.filters?.dictionary && !input.value) restoreList();
    else if (resultPanel.hidden) {
      expandSearch(true);
      renderList();
    }
    else if(words && !results)renderList();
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
  if (!words) return ensureDirectory();
  const w = words.find(x => x.id === id);
  if (!w) return notice(area, '没有找到这个词条，请返回列表重新查找。');
  try {
    // Either original ID (including links from the quiz) opens the same word.
    const scoped = !full && history.state?.filters && results?.find(r => r.term === w.term);
    const item = scoped || fullEntry(w.term);
    const records = await Promise.all(item.rows.map(r => loadDetail(r.w)));
    if (routeId !== request) return;
    renderDetail(item, new Map(records.map(d => [d.id, d])));
    window.czStudy?.('word_open');
    area.focus({preventScroll: true});
  } catch (error) {
    if (routeId === request) {
      window.czStudy?.('word_load_error');
      notice(area,error.message,()=>route(full));
    }
  }
}

// Exercise readiness is independent of the word-search catalogue. Slow
// lesson-order requests must not hold the two answers or a resumed task.
let exerciseReady;
async function prepareExercises(){
  await getRuntime();
  if(opening || earlySetup || !preview?.task)warmRecommendations();
  const loaded=await loadBank();
  bank=loaded.bank;volumes=loaded.books;
  store=new GrowthStore(bank);
  await store.open();
  return loaded;
}
let directoryPending,directoryTries=0;
async function dictionary(){
    const src='./dictionary.bundle.js?v=29a8117116e7';
    const get=()=>deadline(import(src+(directoryTries++?'&retry='+Date.now():'')));
    if(!checkedData)({checkedData}=await get().catch(get));
    const [idx,booksIndex,order]=await Promise.all(['index','textbook-index','lesson-order'].map(name=>checkedData(name)));
    version=idx.version;
    check(order.version===version && booksIndex.version===version);
    cache.clear();byTerm.clear();
    books = volumes.map(b => b.code);
    book.replaceChildren(new Option('全部册次',''));
    for (const b of books) book.add(new Option(longBook(b), b));
    check(Array.isArray(idx.words) && idx.words.length && Array.isArray(booksIndex.works) && booksIndex.works.length);
    words = idx.words.map(wordView);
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
      work.first = catalogueRefs(byId,positions);
      work.starts = new Map(work.lines.map(({text}, i) => [text, positions.starts[i]]));
      for (const sourceLine of work.lines) {
        const {text} = sourceLine, matches = viewMatches(sourceLine,byId);
        const line = norm(text);
        check(Number.isInteger(work.starts.get(text)) && work.starts.get(text) >= 0);
        for (const [id, senses] of Object.entries(matches)) {
          check(byId.has(id) && senses.length && senses.every(i => byId.get(id).labels[i] &&
            Number.isInteger(work.first[id]?.[i]) && work.first[id][i] >= 0));
          byId.get(id).refs.push({number, work, title, line, text, senses});
        }
      }
    });
    if(!chooseVolume) catalog();
    if (location.hash.startsWith('#word/') && history.state?.filters) restoreList();

}
function ensureDirectory(){
  if(directoryPending)return directoryPending;
  const target=()=>location.hash.startsWith('#word/')?$('#content'):$('#results');
  notice(target(),'正在加载词语…');
  directoryPending=dictionary().then(()=>{
    if(location.hash.startsWith('#word/'))return route();
    if(!resultPanel.hidden)renderList();
  }).catch(()=>{
    words=null;directoryPending=null;
    notice(target(),'词语暂时无法读取。',ensureDirectory);
  });
  return directoryPending;
}
async function init() {
  if(loading)return;
  const start=performance.now();
  let stage='materials';
  loading=true;
  const startup=$('#startup');
  if(!startup.hidden)startup.textContent='正在读取学习资料…';
  const slow=setTimeout(()=>{if(!startup.hidden&&!opening&&!inlineDaily&&!editing)startup.replaceChildren(node('p','','学习资料加载较慢。'),button('重新加载',()=>location.reload(),'outline'))},6500);
  try{
    exerciseReady=prepareExercises();
    await exerciseReady;
    if(opening || inlineDaily)return;
    stage='profile';
    if (earlySetup && (store.issue || store.data?.profile)) {
      earlySetup = editing = false;
      $('#profile').hidden = true;
    }
    $('#startup').hidden = true;
    stage='render';
    await enter();
    remindReturningGuest();
  } catch (error) {
    if(loadFailure)loadFailure('home_load_error',error,stage,start);
    // Component failures were already classified by the shared loader.
    if(opening||inlineDaily)return
    const startup=$('#startup');
    // A late background error must not move the controls under a finger.
    if(editing && earlySetup)$('#profile').after(startup);
    startup.hidden=false;
    startup.replaceChildren(node('p','','学习资料暂时无法读取。'),button('重新加载',prepare,'outline'));
  } finally {
    clearTimeout(slow);
    loading = false;
  }
}

history.scrollRestoration = 'manual';
book.addEventListener('change', () => renderList());
function updateMatchesVisibility() {
  if (location.hash !== '#search') history.pushState({fromHome:true}, '', '#search');
  expandSearch(true);
}
input.addEventListener('input', event => {
  if (event.isComposing) return;
  updateMatchesVisibility();
  renderList();
});
input.addEventListener('compositionend', () => {
  updateMatchesVisibility();
  renderList();
});
$('#clear').addEventListener('click', () => choose(''));
$('#search').addEventListener('submit', event => {
  event.preventDefault();
  updateMatchesVisibility();
  if (!input.value.trim()) {
    input.value = '';
    book.value = '';
    setKind('全部');
  } else renderList();
  $('#results').focus({preventScroll: true});
  $('#dictionary').scrollIntoView({block: 'start'});
});
for (const el of document.querySelectorAll('#kinds button')) {
  el.addEventListener('click', () => setKind(el.textContent));
}
for (const el of document.querySelectorAll('.try button')) {
  el.addEventListener('click', () => choose(el.textContent));
}
function openCatalog() {
  chooseVolume(store?.data?.profile?.volume || preview?.profile.volume || volumes[0].volume);
}
$('#study-lesson').onclick = openCatalog;
function expandSearch(open) {
  resultPanel.hidden = $('#cancel-search').hidden = $('.try').hidden = !open;
  $('#dashboard').hidden = open || browsing();
}
function closeSearch() {
  input.value = book.value = state.focus = '';
  state.top = 0;
  state.kind = '全部';
  for (const b of document.querySelectorAll('#kinds button')) {
    b.setAttribute('aria-pressed', String(b.textContent === state.kind));
  }
  $('#clear').hidden = true;
  expandSearch(false);
  resumeHome();
  window.scrollTo(0,0);
}
$('#cancel-search').onclick = () => {
  input.blur();
  if (history.state?.fromHome) return history.back();
  history.replaceState(null, '', location.pathname + location.search);
  closeSearch();
  if (browsing()) route();
};
$('#search').addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing && !resultPanel.hidden) {
    event.preventDefault();
    $('#cancel-search').click();
  }
});
// If both storage APIs are blocked, keep this temporary session in the
// same document. Normal and sessionStorage practice use the original URL.
function deadline(work){let timer;return Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),10000)})]).finally(()=>clearTimeout(timer))}
let volatileUI;
async function memoryPractice(view) {
  const home = document.querySelector('main');
  if (!volatileUI) {
    const quiz=await deadline(import('./quiz.js?v=db10748a9c64'));
    const response = await deadline(fetch('quiz.html',{mode:'same-origin',redirect:'error'}));
    check(response.ok);
    const doc = new DOMParser().parseFromString(await deadline(response.text()),'text/html');
    const panel = node('div');
    panel.append(doc.querySelector('main'),...doc.querySelectorAll('template,dialog'));
    const css = doc.querySelector('link[href^="quiz.css"]');
    panel.append(css);
    document.body.append(panel);
    const back = node('a','return','学习首页');
    back.href = './';
    back.onclick = event => { event.preventDefault(); close(); };
    $('.bar').append(back);
    const close = () => {
      home.hidden = false;
      panel.hidden = back.hidden = true;
      css.disabled = true;
      document.title = HOME;
      enter();
    };
    volatileUI = {panel,back,close,css,quiz};
  }
  const {panel,back,close,css,quiz} = volatileUI;
  panel.hidden = back.hidden = css.disabled = false;
  home.hidden = $('#change-profile').hidden = true;
  await quiz.temporaryPractice(view,store,bank,volumes,close);
}
let dailyAssets,inlineDaily=false;
// Warm only the two presentation files. The home bank has already passed all
// integrity checks. Do not fetch, parse or hash those files again on resume.
function warmDaily(){
  if(dailyAssets)return dailyAssets;
  const css=node('link');
  css.rel='stylesheet';css.href='quiz.css?v=54d31f2aabb6';css.media='print';
  const styles=new Promise(resolve=>{
    css.onload=()=>resolve(true);css.onerror=()=>resolve(false);
  });
  document.head.append(css);
  dailyAssets=Promise.all([styles,import('./quiz.js?v=db10748a9c64')])
    .then(([ok,mod])=>ok&&mod.embeddedDaily?{css,mod}:null,()=>null);
  return dailyAssets;
}
function goDaily(){
  navigating=true;
  location.assign('quiz.html?view=daily');
}
async function exercises(){
  if(!loading && (!bank || !store?.data))prepare();
  await exerciseReady;
}
async function openDaily(resume=false){
  if(inlineDaily||navigating)return;
  inlineDaily=true;
  const start=performance.now();
  if(resume)window.czStudy?.('resume_start',{mode:'daily'});
  const launch=$('#daily');
  launch.disabled=true;
  if(!opening)launch.textContent='正在打开今日学习…';
  const assets=warmDaily();
  const slow=setTimeout(()=>{if(!navigating&&launch.isConnected&&!opening){launch.disabled=false;launch.textContent='重新打开今日学习';launch.onclick=goDaily}},6500);
  let timer;
  try{
    const [ready]=await Promise.all([
      Promise.race([assets,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),6500)})]),
      exercises()
    ]);
    clearTimeout(slow);
    if(navigating)return;
    if(!ready||!store?.data?.profile||store.issue||store.changed()||
      !store.data.dailyTasks[localDay()])return goDaily();
    const {css,mod}=ready;
    const back=node('a','return','学习首页');
    back.href='./';$('.bar').append(back);
    $('main').hidden=$('#change-profile').hidden=true;
    const panel=node('main','frame');
    const warn=node('p');warn.id='warning';warn.hidden=true;warn.setAttribute('role','status');
    const stage=node('div');stage.id='stage';stage.tabIndex=-1;
    panel.append(warn,stage,$('#daily-template').content.cloneNode(true));
    document.body.append(panel);
    $('#opening')?.remove();
    $('.logo').onclick=null;
    css.media='all';
    history.pushState({daily:true},'', 'quiz.html?view=daily');
    window.addEventListener('popstate',()=>location.reload(),{once:true});
    window.czStudy?.('daily_view');
    await mod.embeddedDaily(store,bank,volumes,stage);
    if(resume){
      const visible=()=>{
        if(document.hidden)return;
        document.removeEventListener('visibilitychange',visible);
        if(stage.querySelector('#choices button:enabled'))window.czStudy?.('resume_ready',{mode:'daily',elapsed:performance.now()-start});
      };
      document.addEventListener('visibilitychange',visible);requestAnimationFrame(visible);
    }
  }catch{goDaily()}
  finally{clearTimeout(slow);clearTimeout(timer)}
}
function handlers(entry){
  return {
    current:()=>!store?.issue && (!store?.data || (!store.changed() && (!store.data.profile ||
      store.data.dailyTasks[localDay(new Date(entry.started))]?.opening===entry.token))),
    ready:async()=>{
      await exercises();
      if(!bank||!store?.data||store.issue)return;
      warmDaily();
      return (draft,items,guard)=>mergeOpening(store,bank,draft,items,guard);
    },
    canTemporary:()=>!!(store?.data && !store.temporary && !store.raw && !store.data.profile),
    temporary:()=>{
      if(!store?.data||store.changed()||store.data.profile||store.raw)return false;
      store.useTemporary();window.czStudy?.('temporary',{store:storageMode()});return true;
    },
    continueTask:()=>{
      if(store.temporary){
        if(store.memoryOnly){$('#opening')?.remove();opening=false;$('#storage-note').hidden=false;$('.logo').onclick=null;return startQuiz('daily')}
        return goDaily();
      }
      openDaily();
    }
  };
}
function startQuiz(view) {
  const task=store?.data?.dailyTasks[localDay()] || preview?.task;
  if (view !== 'history' && !(view==='daily' && task?.status==='completed')) {
    window.czStudy?.(view+'_click',{mode:view});
  }
  if (store?.memoryOnly) return memoryPractice(view).catch(() => warn('暂时无法打开练习，请检查网页资源。'));
  if(view==='daily' && task && ['started','ready'].includes(task.status) && !store?.temporary)
    return openDaily(true);
  navigating=true;
  history.replaceState({list:true, filters:listState()}, '');
  location.assign('quiz.html?view=' + view);
}
$('#term-quiz').onclick = () => startQuiz('final');
$('#study-quiz').onclick = () => startQuiz('practice');
$('#wrong-quiz').onclick = () => startQuiz('review');
$('#history-link').onclick = event => {
  if (store?.memoryOnly) { event.preventDefault(); startQuiz('history'); }
  else navigating=true;
};
$('#back').addEventListener('click', () => {
  if (history.state?.filters && !history.state.list) history.back();
  else {
    history.replaceState(null, '', '#search');
    route();
    input.focus();
  }
});
window.addEventListener('hashchange', () => {route();resumeHome()});

function warn(message) {
  const alert = $('#alert');
  alert.hidden = false;
  alert.replaceChildren(node('p','',message),button('重新读取', () => location.reload()));
  alert.scrollIntoView({block:'nearest'});
}

function storageMode() {
  return store?.memoryOnly?'memory':store?.temporary?'temporary':'local';
}

function profileForm(current) {
  editing=true;
  entryUI.profileForm(current,store?.temporary);
}
async function browse(action,draft,pending){
  if(action==='lessons')return chooseVolume(draft.volume || volumes[0].volume);
  if(browsing()){
    history.pushState({fromHome:true}, '', '#search');
    route();
    input.focus();
  }
}
async function persist(current,direct,draft,pending,save){
  if (earlySetup) {
    const label = save.textContent;
    pending(true);
    save.textContent = '正在准备学习…';
    try { await prepare(); }
    finally { pending(false); save.textContent = label; }
    if (!editing || !bank || !store?.data || store.issue || store.data.profile || store.busy) return;
  }
  const g = structuredClone(store.data), now = new Date();
  // On a new date, a first visit uses the newly selected profile.
  const {grade,volume,learningScope,dailyTarget} = draft;
  if (current && (volume !== current.volume || learningScope !== current.learningScope)) g.practiceScope = 'profile';
  g.profile = {grade,volume,learningScope,dailyTarget,createdAt:current?.createdAt ?? +now,updatedAt:+now};
  pending(true);
  const label = save.textContent;
  if (direct) save.textContent = '正在准备学习…';
  try {
    const freshProfile = !current && !g.practice.answered && !g.practice.round &&
      !Object.keys(g.dailyTasks).length && !Object.keys(g.questionProgress).length;
    const task = await ensureTask(g,bank,g.practice,now);
    if (freshProfile) startSimple(task,bank);
    await store.save(g);
    if (!current) window.czStudy?.('setup_saved',{goal:dailyTarget,store:storageMode()});
    editing = false;
    if (direct && g.dailyTasks[localDay()]?.status === 'ready') {
      startQuiz('daily');
      return;
    }
    await enter();
    window.scrollTo(0,0);
    if (!location.hash) $('#daily').focus({preventScroll:true});
  } catch (e) {
    window.czStudy?.('save_error');
    warn(e.message);
    // Only offer a fresh temporary profile when the very first write failed.
    if (!current && !store.temporary && !store.raw && !store.changed() && g.dailyTasks[localDay(now)]) {
      $('#alert').append(button('临时练习（仅本次有效）',async () => {
        if (store.busy || store.changed()) return warn('记录已更新，请重新读取。');
        store.useTemporary();
        try {
          await store.save({...g,revision:store.data.revision});
          window.czStudy?.('temporary',{store:storageMode()});
          editing=false;
          await enter();
        } catch (err) { warn(err.message); }
      }));
    }
  }
  finally { pending(false); save.textContent = label; }
}
$('#change-profile').onclick = async () => {
  const button=$('#change-profile');
  if(!store?.data || loading){
    button.setAttribute('aria-busy','true');
    button.disabled=true;
    try{await prepare()}finally{button.disabled=false;button.removeAttribute('aria-busy')}
  }
  if(store?.data?.profile && !store.issue && !store.busy)profileForm(store.data.profile);
};

function showLesson() {
  const profile = store?.data?.profile || preview?.profile;
  if (!profile || store?.issue) return;
  const current = allowedBooks(volumes,profile).at(-1);
  const choices = works.filter(w => w.book === current && Object.hasOwn(readingLessons,w.title));
  const recent = lastLesson(profile.volume, !!store?.temporary);
  const last = choices.find(w => readingLessons[w.title][0] === recent);
  const work = last || choices[0];
  const link = $('#recent-lesson');
  link.hidden = !work;
  if (!work) return;
  const [id,author] = readingLessons[work.title];
  link.href = 'reading.html?from=catalog#'+id;
  $('#lesson-name').textContent = work.title;
  $('#lesson-name').classList.toggle('long',work.title.length>7);
  $('#lesson-byline').textContent = author;
  $('#lesson-action').textContent = last ? '继续阅读' : '阅读原文';
  $('#lesson-excerpt').textContent = work.lines.find(line => line.text.length <= 40)?.text || work.lines[0].text;
  const img = $('#lesson-picture');
  const base = 'assets/lessons/'+id;
  const small = base+'-320.webp';
  if (img.getAttribute('src') !== small || img.hidden) {
    img.hidden = false;
    img.onerror = () => {
      if (img.getAttribute('src') !== small) return;
      if (img.hasAttribute('srcset') && img.currentSrc.includes('-500.webp')) {
        img.removeAttribute('srcset');
      } else {
        img.hidden = true;
      }
    };
    img.srcset = small+' 320w, '+base+'-500.webp 500w';
    img.src = small;
  }
}

function paintToday(p,today,task,n) {
  const volume=task?.volume||p.volume;
  document.documentElement.dataset.volume=volume[0]+volume.slice(-2,-1);
  const max=task?.target ?? p.dailyTarget;
  $('#scope-label').textContent = p.volume;
  $('#change-profile').setAttribute('aria-label', p.volume+'，学习设置');
  const date = new Date(today+'T12:00:00');
  $('#date').dateTime = today;
  $('#date').textContent = date.toLocaleDateString('zh-CN',{month:'long',day:'numeric'})+' '+date.toLocaleDateString('zh-CN',{weekday:'long'});
  $('#done').textContent = n;
  $('#goal').textContent = '/ '+max+' 题';
  $('#daily-progress').max = max || 1;
  $('#daily-progress').value = n;
  const status=task?.status || 'ready';
  $('#daily').textContent = {ready:'开始今日学习',started:'继续今日学习',completed:'查看今日成果',empty:'暂无可练题目'}[status];
  $('#daily').disabled = !max;
  $('#today').dataset.status = status;
  $('#daily').onclick = () => startQuiz('daily');
}
function dashboard(g, today) {
  preview=undefined;
  window.czStudy?.('home_ready',{goal:g.dailyTasks[today].target,store:storageMode()});
  const task = g.dailyTasks[today], p = g.profile, max = task.target;
  if(!store.temporary && ['ready','started'].includes(task.status))warmDaily();
  paintToday(p,today,task,g.dailyRecords[today].count);
  const notes = [];
  if (task.volume !== p.volume || task.learningScope !== p.learningScope || task.dailyTarget !== p.dailyTarget) {
    notes.push('新设置明天生效。');
  } else if (task.books.length > 1) {
    notes.push((task.books.length===6?'中考复习':'跨册复习')+' · '+task.books[0]+'至'+task.books.at(-1));
  }
  if (max < task.dailyTarget) notes.push('当前学习范围今日可练'+max+'道题。可在学习设置中选择跨册综合复习。');
  const recap = $('#yesterday');
  recap.hidden = true;
  recap.replaceChildren();
  const review = yesterday(g,task,bank);
  const missed = review.filter(row=>!row.to);
  if (missed.length) {
    recap.append(node('summary','','回看昨天的原句'), ...missed.map(row=>reviewLine(bank,row.from)));
    recap.hidden = false;
  }
  $('#task-note').hidden = !notes.length;
  $('#task-note').textContent = notes.join(' ');
  const pending = reviewable(bank,g.practice,p).length;
  $('#pending').hidden = !pending;
  $('#pending').textContent = pending > 99 ? '99+' : String(pending);
  $('#wrong-quiz').setAttribute('aria-label',pending ? '错题重练，待重练 '+pending+' 题' : '错题重练');
  showLesson();
  shownDay = today;
}
let creatingTask = false;
async function enter() {
  const alert = $('#alert');
  alert.hidden = true;
  if (store.issue) {
    preview=undefined;
    window.czStudy?.('storage_issue');
    alert.hidden = false;
    $('#home').hidden = $('#profile').hidden = $('#change-profile').hidden = true;
    alert.replaceChildren(node('h2','',store.issue), node('p','','原记录会保留。你可以临时练习，或在原版本中查看记录。'));
    if (store.recovery) alert.append(button('恢复上次备份',async () => {
      try { await store.recover(); await enter(); } catch { warn('恢复失败，原数据已保留。'); }
    },'ink'));
    alert.append(button('临时练习',() => {
      store.useTemporary();
      window.czStudy?.('temporary',{store:storageMode()});
      enter();
    }));
    return;
  }
  if (store.data.migration?.restart && !store.data.practice.round) {
    alert.hidden = false;
    alert.textContent = '版本更新后，原练习中有题目或选项无法继续。本轮需要重新开始，已答成绩已保留。';
  }
  const foot = $('#storage-note');
  foot.classList.toggle('temporary',store.temporary);
  foot.textContent = store.temporary ? localNotice(store) : window.czSlot.active ? '' : '进度仅保存在当前浏览器，清除数据后会丢失。';
  if (store.temporary) foot.append(button('退出临时练习',exitTemporary));
  if (!store.data.profile) {
    if (!earlySetup) profileForm(null);
    earlySetup = false;
    if (browsing()) await route();
    return;
  }
  const today = localDay();
  if (navigating) return;
  if (!store.data.dailyTasks[today]) {
    // pageshow and visibilitychange may both fire during the recommendation fetch.
    if (creatingTask) return;
    creatingTask = true;
    try {
      const next = structuredClone(store.data);
      await ensureTask(next,bank,next.practice);
      // The destination opens the same validated record and can create today's
      // task itself. Never race it with a late write from the departing home.
      if (navigating) return;
      if (today !== localDay()) {
        setTimeout(refresh, 0);
        return;
      }
      await store.save(next);
    } catch(e) {
      if (navigating) return;
      // A second tab may already have saved a valid task. Adopt its order.
      if (store.changed()) await store.open();
      if (store.issue || !store.data?.dailyTasks[today]) {
        window.czStudy?.('save_error');
        return warn(e.message);
      }
    } finally { creatingTask = false; }
  }
  $('#profile').hidden = true;
  dashboard(store.data,today);
  await route();
  if (location.hash === '#catalog') {
    history.replaceState(null, '', location.pathname+location.search);
    openCatalog();
  }
}
async function refresh() {
  if(opening||inlineDaily)return;
  if (navigating || loading || creatingTask || !store || store.busy || store.issue || !store.data || document.hidden || (volatileUI && !volatileUI.panel.hidden)) return;
  if (editing) {
    if (store.changed()) warn('另一页面已更新记录，请重新读取后再设置。');
    return;
  }
  if (store.changed()) {
    await store.open();
    if (store.issue || !store.data?.profile) return enter();
    if (store.data.dailyTasks[localDay()]) return dashboard(store.data,localDay());
  }
  if (shownDay !== localDay()) await enter();
}
window.addEventListener('storage', e => { if (!e.key || e.key === key) refresh(); });
window.addEventListener('pagehide', () => { navigating=true; });
window.addEventListener('pageshow', event => {
  if(event.persisted)navigating=false;
  if(inlineDaily||opening)return;
  if(event.persisted && !bank && !loading && !location.hash && !$('#picker').open)prepare();
  if (event.persisted && !editing && store?.data?.profile && !$('#profile').hidden) return enter();
  if (event.persisted) showLesson();
  refresh();
});
window.addEventListener('storage', e => {
  if (e.key?.startsWith((window.czSlot.space+"reading."))) showLesson();
});
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,30000);
// Read-only landing view. Never migrate, recover, create a task or save
// progress from these fields. GrowthStore.open remains the authority.
function landingRecord(){
  try{
    if(sessionStorage.getItem(key+'.temporary')!==null)return;
    const h=JSON.parse(localStorage.getItem(key));
    if(h?.schema!==1 || h.version!=='growth-v1' || !Number.isSafeInteger(h.revision))return;
    const p=h.profile,today=localDay();
    if(!p || !targets.includes(p.dailyTarget) || !allowedBooks(volumes,p).length)return;
    const snapshot=typeof h.snapshot==='string' && !!h.snapshot;
    if(!snapshot && (!h.dailyTasks || !h.dailyRecords || h.practice?.version!=='dfb24e1e73f0dc2ad48e'))return;
    const task=snapshot?(h.today?.date===today?h.today:null):h.dailyTasks[today];
    const count=task?(snapshot?task.completedIds?.length:h.dailyRecords[today]?.count):0;
    if(task && (task.date!==today || !Number.isInteger(task.target) || task.target<0 || task.target>15 ||
      !['ready','started','completed','empty'].includes(task.status) || !Number.isInteger(count) || count<0 || count>task.target))return;
    return {profile:p,today,task,count};
  } catch {return}
}
// An existing guest record is local to this browser. No account lookup.
const loginLaunch = Date.parse('2026-12-20T12:33:00+08:00');
const reminderKey = 'cz.returning-guest.v1';
function hasOldProgress(g) {
  const before = t => Number.isSafeInteger(t) && t > 0 && t < loginLaunch;
  const created = g.profile?.createdAt;
  if (!before(created)) return false;
  if ((g.practice.answered > 0 && before(g.practice.last)) ||
      Object.values(g.dailyTasks).some(t => before(t.startedAt) && g.dailyRecords[t.date]?.count > 0) ||
      Object.values(g.questionProgress).some(q => q.recentAttempts.some(a => before(a.at)))) return true;
  // Guest term reviews have no submission dates. Match submitted work to this pre-launch profile only.
  return Object.keys(localStorage).some(k => {
    if (!k.endsWith('.' + created) ||
        !/^lingshi\.classical\.(?:seven\.v1|finals\.v2\.(?:累计)?(?:[七八九][上下]|中考))\.\d+$/.test(k)) return false;
    try {
      const d=JSON.parse(localStorage.getItem(k));
      return !!d?.runs && (d.done?.length > 0 || Object.keys(d.attempts || {}).length > 0 ||
        Object.values(d.runs).some(r => r.first || r.done || r.blocks?.some(b => b.submitted)));
    } catch { return false; }
  });
}

// A slow first load must not interrupt an action the student has already started.
let leftLanding = !!location.hash;
const leaveLanding = () => { leftLanding = true; };
for (const ev of ['pointerdown','touchstart','keydown','pagehide','hashchange']) {
  window.addEventListener(ev, leaveLanding, {once:true,passive:true,capture:true});
}
function remindReturningGuest() {
  const slot = window.czSlot;
  const dialog = $('#returning-guest');
  function canShow() {
    return !leftLanding && !location.hash && !opening && !inlineDaily && !navigating && !editing &&
      !document.hidden && !slot.active && !slot.unfinished && !slot.locked() && slot.current() &&
      !$('#home').hidden && !$('#dashboard').hidden && $('#alert').hidden && !$('dialog[open]') &&
      store?.data?.profile && !store.issue && !store.temporary && !store.busy && !store.memoryOnly &&
      !localStorage.getItem(reminderKey) && !localStorage.getItem(slot.transition) &&
      !localStorage.getItem(slot.space + 'opening.1') && !store.changed();
  }
  function present() {
    if (!canShow() || !hasOldProgress(store.data)) return;
    window.czDialogs?.();
    if (typeof dialog.showModal !== 'function') return;
    // Skip the prompt if the browser cannot remember that it was shown.
    localStorage.setItem(reminderKey, '1');
    if (localStorage.getItem(reminderKey) !== '1') return;
    try {
      dialog.showModal();
      if (!dialog.open) throw Error('not opened');
    } catch {
      localStorage.removeItem(reminderKey);
      return;
    }
    const close = () => { if (dialog.open) dialog.close(); };
    const skip = () => { close(); window.czStudy?.('return_skip'); };
    $('#return-skip').onclick = skip;
    dialog.addEventListener('cancel', e => { e.preventDefault(); skip(); });
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) skip();
    });
    $('#return-register').onclick = () => {
      close();
      if (slot.current()) {
        window.czStudy?.('return_click');
        location.assign('./account.html?from=returning');
      }
    };
    window.addEventListener('pagehide', close, {once:true});
    window.czStudy?.('return_shown');
  }
  function attempt() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', attempt);
    try {
      if (!canShow()) return;
      if (navigator.locks) navigator.locks.request(reminderKey, present).catch(()=>{});
      else present();
    } catch { /* An optional reminder must never block learning. */ }
  }
  if (document.hidden) document.addEventListener('visibilitychange', attempt);
  else attempt();
}

let preparing;
function prepare(){
  if(loading || (bank && store?.data && !store.issue))return preparing;
  preparing=init();
  return preparing;
}
volumes=catalogue(['七上','七下','八上','八下','九上','九下'].map(book=>({book})));
works=[{"book":"七上","title":"咏雪","lines":[{"text":"谢太傅寒雪日内集，与儿女讲论文义。"}]},{"book":"七上","title":"陈太丘与友期行","lines":[{"text":"过中不至，太丘舍去，去后乃至。"}]},{"book":"七上","title":"《论语》十二章","lines":[{"text":"子曰：“温故而知新，可以为师矣。”"}]},{"book":"七上","title":"诫子书","lines":[{"text":"淫慢则不能励精，险躁则不能治性。"}]},{"book":"七上","title":"狼","lines":[{"text":"乃悟前狼假寐，盖以诱敌。"}]},{"book":"七上","title":"穿井得一人","lines":[{"text":"及其家穿井，告人曰：“吾穿井得一人。”"}]},{"book":"七上","title":"杞人忧天","lines":[{"text":"其人舍然大喜，晓之者亦舍然大喜。"}]},{"book":"七下","title":"孙权劝学","lines":[{"text":"及鲁肃过寻阳，与蒙论议，大惊曰：“卿今者才略，非复吴下阿蒙！”"}]},{"book":"七下","title":"卖油翁","lines":[{"text":"因曰：“我亦无他，惟手熟尔。”"}]},{"book":"七下","title":"陋室铭","lines":[{"text":"苔痕上阶绿，草色入帘青。"}]},{"book":"七下","title":"爱莲说","lines":[{"text":"水陆草木之花，可爱者甚蕃。"}]},{"book":"七下","title":"活板","lines":[{"text":"不用，则以纸帖之，每韵为一帖，木格贮之。"}]},{"book":"八上","title":"三峡","lines":[{"text":"每至晴初霜旦，林寒涧肃，常有高猿长啸，属引凄异，空谷传响，哀转久绝。"}]},{"book":"八上","title":"答谢中书书","lines":[{"text":"自康乐以来，未复有能与其奇者。"}]},{"book":"八上","title":"记承天寺夜游","lines":[{"text":"念无与为乐者，遂至承天寺寻张怀民。"}]},{"book":"八上","title":"与朱元思书","lines":[{"text":"夹岸高山，皆生寒树，负势竞上，互相轩邈，争高直指，千百成峰。"}]},{"book":"八上","title":"得道多助，失道寡助","lines":[{"text":"以天下之所顺，攻亲戚之所畔，故君子有不战，战必胜矣。"}]},{"book":"八上","title":"富贵不能淫","lines":[{"text":"景春曰：“公孙衍、张仪岂不诚大丈夫哉？一怒而诸侯惧，安居而天下熄。”"}]},{"book":"八上","title":"生于忧患，死于安乐","lines":[{"text":"人恒过，然后能改；困于心，衡于虑，而后作；征于色，发于声，而后喻。"}]},{"book":"八上","title":"愚公移山","lines":[{"text":"寒暑易节，始一反焉。"}]},{"book":"八上","title":"周亚夫军细柳","lines":[{"text":"先驱曰：“天子且至！”"}]},{"book":"八下","title":"桃花源记","lines":[{"text":"晋太元中，武陵人捕鱼为业。"}]},{"book":"八下","title":"小石潭记","lines":[{"text":"从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。"}]},{"book":"八下","title":"核舟记","lines":[{"text":"中轩敞者为舱，箬篷覆之。"}]},{"book":"八下","title":"北冥有鱼","lines":[{"text":"北冥有鱼，其名为鲲。"}]},{"book":"八下","title":"庄子与惠子游于濠梁之上","lines":[{"text":"庄子曰：“鲦鱼出游从容，是鱼之乐也。”"}]},{"book":"八下","title":"虽有嘉肴","lines":[{"text":"虽有嘉肴，弗食，不知其旨也；虽有至道，弗学，不知其善也。"}]},{"book":"八下","title":"大道之行也","lines":[{"text":"选贤与能，讲信修睦。"}]},{"book":"八下","title":"马说","lines":[{"text":"策之不以其道，食之不能尽其材，鸣之而不能通其意，执策而临之，曰：“天下无马！”"}]},{"book":"九上","title":"岳阳楼记","lines":[{"text":"登斯楼也，则有心旷神怡，宠辱偕忘，把酒临风，其喜洋洋者矣。"}]},{"book":"九上","title":"醉翁亭记","lines":[{"text":"宴酣之乐，非丝非竹，射者中，弈者胜，觥筹交错，起坐而喧哗者，众宾欢也。"}]},{"book":"九上","title":"湖心亭看雪","lines":[{"text":"及下船，舟子喃喃曰：“莫说相公痴，更有痴似相公者。”"}]},{"book":"九上","title":"曹刿论战","lines":[{"text":"对曰：“小惠未遍，民弗从也。”"}]},{"book":"九上","title":"邹忌讽齐王纳谏","lines":[{"text":"明日徐公来，孰视之，自以为不如；窥镜而自视，又弗如远甚。"}]},{"book":"九上","title":"陈涉世家","lines":[{"text":"陈胜、吴广皆次当行，为屯长。"}]},{"book":"九上","title":"出师表","lines":[{"text":"臣不胜受恩感激，今当远离，临表涕零，不知所言。"}]},{"book":"九下","title":"鱼我所欲也","lines":[{"text":"呼尔而与之，行道之人弗受；蹴尔而与之，乞人不屑也。"}]},{"book":"九下","title":"唐雎不辱使命","lines":[{"text":"秦王怫然怒，谓唐雎曰：“公亦尝闻天子之怒乎？”"}]},{"book":"九下","title":"送东阳马生序","lines":[{"text":"余朝京师，生以乡人子谒余，撰长书以为贽，辞甚畅达。"}]}];
catalog();
let earlySetup = entryUI.fresh && !opening;
editing=earlySetup;
entryUI.connect({
  handlers,browse,persist,storageMode,
  opened(){opening=true;editing=false;warmDaily()},
  cancel(){editing=false;enter()},
  allowed:()=>editing&&!store?.busy
});
if(opening){$('#storage-note').hidden=true;warmDaily()}
else if(!earlySetup && (!location.hash || directResource())){
  preview=landingRecord();
  if(preview){
    if(!location.hash && ['ready','started'].includes(preview.task?.status))warmDaily();
    paintToday(preview.profile,preview.today,preview.task,preview.count);
    showLesson();
    $('#home').hidden=$('#change-profile').hidden=false;
    $('#startup').hidden=true;
    window.czStudy?.('home_visible',{elapsed:performance.now()});
  }
}
function directResource(){return /^#(?:catalog$|search$|word\/)/.test(location.hash)}
const deferred=!opening&&directResource()&&(preview||earlySetup);
function resumeHome(){if(!opening&&!inlineDaily&&!bank&&!location.hash&&!$('#picker').open)prepare()}
if(deferred&&location.hash==='#catalog'){
  $('#picker').addEventListener('close',()=>setTimeout(resumeHome,120),{once:true});
  history.replaceState(null,'',location.pathname+location.search);
  window.czDialogs?.();
  openCatalog();
}
window.czBooted?.();
if(deferred){if(location.hash)route()}else if(!opening)prepare();
