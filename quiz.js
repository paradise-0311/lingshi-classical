import {hashes} from './quiz-integrity.js';
import {answer, begin, candidates, check, draw, fresh, makeBank, modes, next, restore, storageKey} from './quiz-core.js';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const backupKey = storageKey + '.backup';
const title = t => t.startsWith('《') ? t : '《' + t + '》';
const grade = b => b[0] + '年级' + b[1] + '册';
const temporary = '浏览器未能保存记录。本次可继续练习，离开页面后进度可能丢失。';
let bank, state, previous, memory = false;

function el(tag, text, style) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (style) element.className = style;
  return element;
}

function button(text, click, style = 'solid') {
  const b = el('button', text, style);
  b.onclick = click;
  return b;
}

function show(...children) {
  stage.replaceChildren(...children);
  stage.focus({preventScroll: true});
  window.scrollTo(0, 0);
}

function template(id) {
  show($('#' + id).content.cloneNode(true));
}

function message(text) {
  $('#warning').hidden = !text;
  $('#warning').textContent = text;
}

function confirmAction(label, text, action) {
  const dialog = $('#dialog');
  $('#dialog-title').textContent = label;
  $('#dialog-message').textContent = text;
  $('#cancel').onclick = () => dialog.close();
  $('#confirm').textContent = label;
  $('#confirm').onclick = () => { dialog.close(); action(); };
  dialog.showModal();
}

function temporaryMode() {
  memory = true;
  message(temporary);
}

function save() {
  if (memory) return true;
  try {
    if (localStorage.getItem(storageKey) !== previous) {
      loadRecord('另一页面更新了进度，已载入最新记录。');
      return false;
    }
    if (previous !== null) localStorage.setItem(backupKey, previous);
    previous = JSON.stringify(state);
    localStorage.setItem(storageKey, previous);
  } catch { temporaryMode(); }
  return true;
}

function clearRecord() {
  confirmAction('清除学习记录', '本浏览器的自测进度、错题、已掌握题目和备份都会清除，无法撤销。', () => {
    state = fresh(bank.version);
    try {
      localStorage.removeItem(backupKey);
      localStorage.removeItem(storageKey);
      previous = null;
      memory = false;
      message('');
    } catch {
      memory = true;
      message('浏览器禁止访问本地存储，只清除了本页进度。');
    }
    settings();
  });
}

function repair() {
  let backup;
  try { backup = restore(localStorage.getItem(backupKey), bank); } catch { /* No intact copy. */ }
  const box = el('section', undefined, 'panel report');
  box.append(el('h1', '学习记录暂时无法读取'),
    el('p', backup ? '可以恢复到上一次保存的进度。' : '记录已损坏或版本不符。可暂时练习，原记录会保留。', 'muted'));
  if (backup) box.append(button('恢复上次进度', () => {
    const raw = JSON.stringify(backup);
    try {
      localStorage.setItem(storageKey, raw);
      loadRecord('已恢复上次进度。');
    } catch { message('恢复失败，可先使用临时练习。'); }
  }));
  box.append(button('临时练习', () => { state = fresh(bank.version); temporaryMode(); settings(); }, 'light'),
    button('清除学习记录', clearRecord, 'link'));
  show(box);
}

function loadRecord(info = '') {
  $('#dialog').close();
  message(info);
  state = fresh(bank.version);
  try { previous = localStorage.getItem(storageKey); }
  catch { temporaryMode(); }
  if (!memory && previous !== null) {
    try { state = restore(previous, bank); }
    catch { return repair(); }
  }
  if (state.round) question();
  else settings();
}

function reviewPicks() {
  return draw(state.wrong.map(id => bank.all.get(id)), state.settings.count);
}

function launch(picks, review = false) {
  if (!picks.length || state.round) return;
  begin(state, picks, review);
  if (save()) question();
}

function settings() {
  template('settings');
  const f = state.settings;
  const books = [...new Set(bank.works.map(w => w.book))];
  const bookSelect = $('#grade'), workSelect = $('#work');
  for (const b of books) bookSelect.add(new Option(grade(b), b));
  bookSelect.value = f.book;
  function workList() {
    workSelect.replaceChildren(new Option('全部课文', ''));
    bank.works.forEach((w, i) => {
      if (!f.book || w.book === f.book) workSelect.add(new Option(title(w.title), i));
    });
    workSelect.value = f.work;
  }
  workList();
  bookSelect.onchange = () => { f.book = bookSelect.value; f.work = ''; workList(); update(); };
  workSelect.onchange = () => { f.work = workSelect.value; update(); };
  $('#history').onclick = historyPage;
  const modeButtons = stage.querySelectorAll('[data-mode]');
  const kinds = stage.querySelectorAll('#kind button');
  const sizes = stage.querySelectorAll('#amount button');
  for (const b of modeButtons) b.onclick = () => { f.mode = b.dataset.mode; update(); };
  for (const b of kinds) b.onclick = () => { f.kind = b.textContent; update(); };
  let batch;
  for (const b of sizes) b.onclick = () => { f.count = Number(b.dataset.size); displayCount(); };
  $('#start').onclick = () => launch(batch.slice(0, f.count));
  $('#review').onclick = () => launch(reviewPicks(), true);
  function update() {
    for (const b of modeButtons) b.setAttribute('aria-pressed', b.dataset.mode === f.mode);
    for (const b of kinds) b.setAttribute('aria-pressed', b.textContent === f.kind);
    $('#kind').hidden = f.mode !== 'single';
    const note = $('#scope-note');
    note.hidden = f.mode === 'single';
    note.textContent = f.mode === 'meaning' ? '实词专练 · 比较不同课文中的同一个词。' : '虚词专练 · 比较两个句子中的同一个虚词。';
    batch = draw(candidates(bank, f), 30);
    displayCount();
  }
  function displayCount() {
    const n = batch.length, actual = Math.min(n, f.count);
    for (const b of sizes) {
      const size = Number(b.dataset.size);
      b.disabled = n <= size - 10;
      b.textContent = (b.disabled ? size : Math.min(n, size)) + ' 题';
      b.setAttribute('aria-pressed', !b.disabled && Math.min(n, size) === actual);
    }
    const tip = $('#available');
    tip.textContent = n < f.count ? '原句不重复，本轮可练 ' + actual + ' 题。' : '每轮不重复使用同一句原文。';
    if (f.work !== '' && f.mode === 'meaning') {
      tip.textContent = '跨篇比较至少需要两篇课文。';
      tip.append(button('改为全部课文', () => { f.work = ''; workList(); update(); }, 'link'));
    } else if (!n) {
      tip.textContent = '当前范围没有可用题目，请调整课文或训练类型。';
    }
    $('#start').disabled = !n;
    $('#start').textContent = n ? '开始练习 · ' + actual + ' 题' : '暂无可练题目';
    const amount = reviewPicks().length;
    $('#review-count').textContent = amount ? '全部范围共 ' + state.wrong.length + ' 题，本轮重练 ' + amount + ' 题。'
      : '答错或还不确定的题目会保存在这里。';
    $('#review').disabled = !amount;
    $('#review').textContent = amount ? '重练 ' + amount + ' 题' : '暂无错题';
  }
  update();
}

function historyPage() {
  const s = state;
  const page = el('section', undefined, 'panel report');
  page.append(el('h1', '学习记录'));
  const stats = el('dl');
  for (const [name, value] of [
    ['完成练习', s.completed + ' 次'], ['累计答题', s.answered], ['客观题答对', s.correct],
    ['翻卡选掌握', s.known], ['已掌握题目', s.mastered.length], ['待重练', s.wrong.length]
  ]) {
    const cell = el('div');
    cell.append(el('dt', name), el('dd', value));
    stats.append(cell);
  }
  page.append(stats, el('p', '最近练习　' + (s.last ? new Date(s.last).toLocaleString('zh-CN') : '暂无记录')),
    el('p', '答对或自评掌握的题目计入已掌握。翻卡单独统计。学习记录仅保存在本浏览器。', 'muted'));
  const picks = reviewPicks();
  if (picks.length) page.append(button('错题重练 · ' + picks.length + ' 题', () => launch(picks, true)));
  page.append(button('返回练习设置', settings, 'light'), button('清除学习记录', clearRecord, 'link'));
  show(page);
}

function renderQuote(part, index, pair) {
  const {book, title: name} = bank.works[part.work];
  const box = el('div', undefined, 'quotation');
  const source = el('div', undefined, 'source');
  if (pair) source.append(el('b', index ? '乙' : '甲'));
  source.append(title(name) + ' · ' + grade(book));
  const p = el('p', undefined, 'quote');
  let cursor = 0;
  for (const [a, b] of part.spans) {
    p.append(part.text.slice(cursor, a), el('mark', part.text.slice(a, b)));
    cursor = b;
  }
  p.append(part.text.slice(cursor));
  box.append(source, p);
  return box;
}

function option(q, value) {
  return q.parts.length === 2 ? (value ? '相同' : '不同') : q.w.labels[value];
}

function feedback(q, value) {
  const box = $('#feedback'), pair = q.parts.length === 2, card = !q.options.length;
  const answered = value !== undefined, ok = value === q.answer;
  box.hidden = false;
  box.className = !answered ? 'revealed' : ok ? 'right' : 'wrong';
  let verdict = q.w.kind === '虚词' ? '标准用法' : '标准义项';
  if (answered) verdict = card ? (ok ? '已掌握' : '还不确定') : (ok ? '回答正确' : '回答错误');
  const heading = el('h2', verdict);
  if (pair) heading.append(' · 正确答案为“' + option(q, q.answer) + '”');
  box.append(heading);
  q.parts.forEach(({w, sense}, i) => {
    const prefix = pair ? (i ? '乙' : '甲') : card ? w.term : '正确答案';
    box.append(el('p', prefix + '　' + w.labels[sense], 'definition'));
    const details = [w.readings[sense], w.pos[sense], ...w.keywords[sense].filter(x => x !== w.labels[sense])];
    box.append(el('p', [...new Set(details)].join(' · '), 'explanation'));
  });
  if (answered) {
    const footer = el('div', undefined, 'feedback-footer');
    if (!ok) footer.append(el('span', '已加入错题重练'));
    const a = el('a', '查看“' + q.w.term + '”详情', 'link');
    a.href = './#word/' + q.w.id;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', a.textContent + '（新标签页）');
    footer.append(a);
    box.append(footer);
  }
}

function question(afterAction = false) {
  const top = window.scrollY;
  template('question');
  const r = state.round, i = r.index;
  const {id, order} = r.queue[i], q = bank.all.get(id);
  const pair = q.parts.length === 2, card = !order.length;
  const chosen = r.answers[i], answered = chosen !== undefined;
  $('#mode').textContent = (r.review ? '错题重练' : modes[q.mode]);
  $('#progress').textContent = (i + 1) + ' / ' + r.queue.length;
  $('progress').max = r.queue.length;
  $('progress').value = i + 1;
  const last = r.answers.length === r.queue.length;
  $('#quit').textContent = last ? '查看结果' : '退出练习';
  $('#quit').onclick = () => last ? finish() : confirmAction('退出练习', '保留已答题目的记录，结束本轮练习。', () => {
    state.round = null;
    if (save()) settings();
  });
  const virtual = q.w.kind === '虚词', subject = virtual ? '用法' : '意思';
  $('.tag').textContent = q.w.kind;
  $('.tag').classList.toggle('virtual', virtual);
  const term = '“' + q.w.term + '”';
  if (pair) {
    $('#prompt').textContent = q.parts.some(p => p.spans.length > 1)
      ? '甲、乙两句中高亮的' + term + '的' + subject + '是否相同？'
      : virtual ? '两处虚词的用法是否相同？' : '两处加点词语的意思是否相同？';
  } else {
    const prompt = virtual ? '有什么用法？' : '是什么意思？';
    $('#prompt').textContent = card ? '想一想，' + term + prompt : term + '在句中' + prompt;
  }
  q.parts.forEach((part, j) => $('#quotes').append(renderQuote(part, j, pair)));
  function respond(value) {
    answer(state, q, value);
    if (save()) question(true);
  }
  const actions = $('#actions'), choices = $('#choices');
  if (pair) choices.className = 'pair';
  order.forEach((v, j) => {
    const b = button('', () => respond(v), 'option');
    b.dataset.value = v;
    b.append(el('span', 'ABCD'[j]), el('span', option(q, v)));
    if (answered) {
      b.disabled = true;
      if (v === q.answer || v === chosen) {
        b.classList.add(v === q.answer ? 'right' : 'wrong');
        b.append(el('small', v === chosen ? '你的选择' : '正确答案'));
      }
    }
    choices.append(b);
  });
  if (answered || r.revealed) feedback(q, chosen);
  if (answered) {
    const b = button(last ? '查看本轮结果' : '下一题', () => {
      if (last) return finish();
      next(state);
      if (save()) question();
    });
    b.id = 'next';
    actions.append(b);
  } else if (card) {
    if (r.revealed) {
      actions.append(button('还不确定', () => respond(0), 'light'), button('掌握', () => respond(1)));
    } else {
      actions.append(button('查看答案', () => { r.revealed = true; if (save()) question(true); }));
    }
  }
  if (afterAction) {
    window.scrollTo(0, top);
    $('#feedback').focus({preventScroll: true});
    if (actions.getBoundingClientRect().bottom > innerHeight - 12) {
      actions.scrollIntoView({block: 'end'});
    }
  }
}

function finish() {
  const r = state.round;
  let correct = 0, known = 0, cards = 0;
  r.queue.forEach(({id}, i) => {
    const q = bank.all.get(id);
    if (!q.options.length) { cards++; known += r.answers[i]; }
    else correct += Number(q.answer === r.answers[i]);
  });
  next(state);
  if (!save()) return;
  const n = r.queue.length, report = el('section', undefined, 'panel report');
  report.append(el('h1', '本轮练习完成'), el('p', '共完成 ' + n + ' 题', 'muted'));
  if (cards < n) report.append(el('p', '客观题答对 ' + correct + ' / ' + (n - cards) + ' 题'));
  if (cards) report.append(el('p', '翻卡掌握 ' + known + ' / ' + cards + ' 题'));
  const wrong = reviewPicks();
  if (wrong.length) report.append(button('错题重练 · ' + wrong.length + ' 题', () => launch(wrong, true)));
  report.append(button('返回练习设置', settings, 'light'), button('学习记录', historyPage, 'link'));
  show(report);
}

// Only same-origin, byte-for-byte verified public files are used for practice.
async function read(name) {
  const result = await fetch('data/' + name + '.json', {mode: 'same-origin', credentials: 'omit',
    redirect: 'error', cache: 'no-cache', signal: AbortSignal.timeout(12000)});
  check(result.ok);
  const bytes = await result.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  check([...digest].map(n => n.toString(16).padStart(2, '0')).join('') === hashes[name]);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function init() {
  show(el('div', '正在读取自测题目…', 'notice'));
  try {
    const [manifest, data, index, texts] = await Promise.all(['manifest','quiz','index','textbook-index'].map(read));
    check(manifest.schema === 2 && manifest.version === data.version);
    bank = makeBank(data, index, texts);
  } catch {
    const box = el('div', undefined, 'notice');
    box.append(el('p', '无法读取完整的自测资料，请检查本地版本后重试。'), button('重新加载', init, 'outline'));
    show(box);
    return;
  }
  loadRecord();
}

function sync() {
  if (!bank || memory) return;
  try {
    if (localStorage.getItem(storageKey) !== previous) loadRecord('已更新本地进度。');
  } catch { temporaryMode(); }
}

window.addEventListener('storage', sync);
window.addEventListener('pageshow', sync);
init();
