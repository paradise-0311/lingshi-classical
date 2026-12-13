import {hashes} from './quiz-integrity.js?v=1125r1';
import {answer, begin, candidates, check, draw, examLabels, fresh, makeBank, modes, next, progress, restore, storageKey} from './quiz-core.js?v=1125r1';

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
  if (bank?.isolated.length) {
    text += ' 部分教材位置未通过核验，已隔离 ' + bank.isolated.length + ' 道单句题和 ' +
      bank.skippedPairs + ' 道比较题。请联系老师。';
  }
  $('#warning').hidden = !text;
  $('#warning').textContent = text;
}

function confirmAction(label, text, action) {
  const dialog = $('#dialog');
  dialog.querySelector('#pause')?.remove();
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

// localStorage has no transaction across keys. Stage and validate both
// snapshots, then roll the backup back if the primary write is rejected.
function writeSnapshots(primary, backup, oldBackup) {
  if (localStorage.getItem(storageKey) !== previous || localStorage.getItem(backupKey) !== oldBackup) {
    loadRecord('另一页面更新了进度，已载入最新记录。');
    return false;
  }
  const rotate = backup !== oldBackup;
  if (rotate) localStorage.setItem(backupKey, backup);
  try {
    if (localStorage.getItem(storageKey) !== previous) {
      loadRecord('另一页面更新了进度，已载入最新记录。');
      return false;
    }
    if (primary !== previous) localStorage.setItem(storageKey, primary);
    previous = primary;
    return true;
  } catch (error) {
    if (rotate && localStorage.getItem(backupKey) === backup) {
      if (oldBackup === null) localStorage.removeItem(backupKey);
      else localStorage.setItem(backupKey, oldBackup);
    }
    throw error;
  }
}

function save() {
  if (memory) return true;
  try {
    const backup = localStorage.getItem(backupKey);
    return writeSnapshots(JSON.stringify(state), previous ?? backup, backup);
  } catch {
    temporaryMode();
    return true;
  }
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
  let backup, backupRaw;
  try {
    backupRaw = localStorage.getItem(backupKey);
    backup = restore(backupRaw, bank);
  } catch { /* No intact copy. */ }
  const box = el('section', undefined, 'panel report');
  box.append(el('h1', '学习记录暂时无法读取'),
    el('p', backup ? '可以恢复到上一次保存的进度。' : '记录已损坏或版本不符。可暂时练习，原记录会保留。', 'muted'));
  if (backup) box.append(button('恢复上次进度', () => {
    try {
      if (localStorage.getItem(storageKey) !== previous || localStorage.getItem(backupKey) !== backupRaw) {
        loadRecord('记录已更新，已重新读取。');
        return;
      }
      const raw = snapshot(backupRaw).raw;
      if (!writeSnapshots(raw, raw, backupRaw)) return;
      loadRecord('已恢复上次进度。');
    } catch { message('恢复失败，可先使用临时练习。'); }
  }));
  box.append(button('临时练习', () => { state = fresh(bank.version); temporaryMode(); settings(); }, 'light'),
    button('清除学习记录', clearRecord, 'link'));
  show(box);
}

function snapshot(raw) {
  const value = restore(raw, bank);
  if (JSON.parse(raw).version === bank.version) return {raw, value};
  const migrated = JSON.stringify(value);
  return {raw: migrated, value: restore(migrated, bank)};
}

function loadRecord(info = '') {
  $('#dialog').close();
  message(info);
  state = fresh(bank.version);
  try { previous = localStorage.getItem(storageKey); }
  catch { temporaryMode(); }
  if (!memory) {
    let primary;
    try {
      primary = previous === null ? null : snapshot(previous);
    } catch { return repair(); }
    try {
      const oldBackup = localStorage.getItem(backupKey);
      if (!primary && oldBackup !== null) return repair();
      if (primary) {
        state = primary.value;
        let backup = null;
        if (oldBackup !== null) {
          try { backup = snapshot(oldBackup).raw; }
          catch {
            memory = true;
            message('备份无法读取。原记录已保留，本页暂不保存进度。');
            $('#warning').append(button('用有效记录重建备份', () => {
              confirmAction('重建备份', '将用开始临时练习前的有效记录替换损坏的备份，临时练习进度将丢失。', () => {
                try {
                  memory = false;
                  if (writeSnapshots(primary.raw, primary.raw, oldBackup)) loadRecord('已重建备份。');
                } catch { temporaryMode(); }
              });
            }, 'link'));
            if (state.round) question();
            else settings();
            return;
          }
        }
        const upgraded = primary.raw !== previous;
        if (upgraded || backup !== oldBackup) {
          if (!writeSnapshots(primary.raw, backup, oldBackup)) return;
          if (upgraded) message('题库已更新，旧轮次已结束。累计成绩、设置和有效题目记录已保留。');
        }
      }
    } catch {
      memory = true;
      message('无法安全更新学习记录和备份。已保留原记录，本页暂时练习，进度不会保存。请重新加载后再试。');
    }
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
  let batch, poolSize;
  for (const b of sizes) b.onclick = () => { f.count = Number(b.dataset.size); displayCount(); };
  $('#start').onclick = () => launch(batch.slice(0, f.count));
  $('#review').onclick = () => launch(reviewPicks(), true);
  function update() {
    for (const b of modeButtons) b.setAttribute('aria-pressed', b.dataset.mode === f.mode);
    for (const b of kinds) b.setAttribute('aria-pressed', b.textContent === f.kind);
    $('#kind').hidden = f.mode !== 'single';
    const cross = f.mode === 'meaning';
    workSelect.disabled = cross;
    workSelect.parentElement.hidden = cross;
    $('.sources').classList.toggle('cross', cross);
    const note = $('#scope-note');
    note.hidden = false;
    note.textContent = cross ? '每题对照两篇课文中的同一个实词，按册次选范围。' :
      f.mode === 'usage' ? '比较两句中虚词的意义或用法。“其”和“之”只比较用法。' :
      '读教材原句，判断高亮词的意思或用法。';
    const pool = candidates(bank, f);
    poolSize = pool.length;
    batch = draw(pool, 30);
    displayCount();
  }
  function displayCount() {
    const n = batch.length, actual = Math.min(n, f.count);
    for (const b of sizes) {
      const size = Number(b.dataset.size);
      b.setAttribute('aria-pressed', size === f.count);
    }
    const tip = $('#available');
    tip.textContent = '可选 ' + poolSize.toLocaleString('zh-CN') + ' 题 · 本轮 ' + actual + ' 题 · 原句不重复';
    if (!n) {
      tip.textContent = f.mode === 'meaning' ? '本册没有可跨篇比较的实词题。' : '当前范围没有可用题目。';
      tip.append(button('查看全部册次', () => {
        f.book = f.work = bookSelect.value = '';
        workList();
        update();
      }, 'link'));
    }
    $('#start').disabled = !n;
    $('#start').textContent = n ? '开始练习 · ' + actual + ' 题' : '暂无可练题目';
    const amount = reviewPicks().length;
    $('#review-count').textContent = amount ? '全部范围共 ' + state.wrong.length + ' 题，本轮重练 ' + amount + ' 题。'
      : '答错的题目会保存在这里。';
    $('#review').disabled = !amount;
    $('#review').textContent = amount ? '重练 ' + amount + ' 题' : '暂无错题';
  }
  update();
}

function historyPage() {
  const s = state, {kinds, training, words} = progress(s, bank);
  const heading = el('div', undefined, 'heading');
  heading.append(el('h1', '学习记录'), button('返回练习设置', settings, 'link'));
  const page = el('section', undefined, 'history');
  const summary = el('div', undefined, 'panel summary-stats');
  const stats = el('dl');
  const rate = s.answered ? Number((s.correct * 100 / s.answered).toFixed(1)) + '%' : '—';
  for (const [name, value] of [
    ['完成练习', s.completed + ' 次'], ['累计答题', s.answered], ['累计正确', s.correct],
    ['累计正确率', rate], ['已掌握题目', s.mastered.length], ['待重练题目', s.wrong.length]
  ]) {
    const cell = el('div');
    cell.append(el('dt', name), el('dd', value));
    stats.append(cell);
  }
  const bar = el('div', undefined, 'review-line');
  bar.append(el('p', s.last ? '最近练习　' + new Date(s.last).toLocaleString('zh-CN') : '还没有作答记录。', 'muted'));
  if (s.wrong.length) {
    const review = button('全部错题重练', () => launch(reviewPicks(), true));
    review.id = 'review-all';
    bar.append(review);
  }
  summary.append(stats, bar);
  page.append(heading, summary);
  if (words.length) {
    page.append(el('h2', '当前题目状态'),
      el('p', '每题只计最近一次对错，重练答对后移入已掌握。每轮最多 ' + s.settings.count + ' 题，同一句原文只出现一次。', 'muted'));
    const groups = el('div', undefined, 'progress-groups');
    function breakdown(scope, title, rows) {
      const table = el('table', undefined, 'breakdown');
      table.dataset.group = scope;
      table.append(el('caption', title));
      const header = table.createTHead().insertRow();
      for (const label of [title, '已掌握', '待重练', '操作']) {
        const th = el('th', label);
        th.scope = 'col';
        header.append(th);
      }
      const body = table.createTBody();
      for (const {key, mastered, wrong} of rows) {
        const tr = body.insertRow();
        tr.dataset.key = key;
        const label = scope === 'mode' ? modes[key] : key;
        const th = el('th', label);
        th.scope = 'row';
        tr.append(th);
        tr.insertCell().textContent = mastered;
        tr.insertCell().textContent = wrong.length;
        const action = tr.insertCell();
        if (wrong.length) {
          const retry = button('重练', () => launch(draw(wrong, s.settings.count), true), 'link');
          retry.setAttribute('aria-label', '重练“' + label + '”的错题');
          action.append(retry);
        } else action.textContent = '—';
      }
      return table;
    }
    const rows = (map, keys) => keys.map(key => map.get(key) || {key, wrong: [], mastered: 0});
    groups.append(breakdown('kind', '词语类型', rows(kinds, ['实词', '虚词'])),
      breakdown('mode', '训练模式', rows(training, Object.keys(modes))));
    const wordTable = breakdown('word', '词语', words);
    const tools = el('div', undefined, 'word-tools');
    tools.append(el('h2', '按词语查看'));
    const search = el('input');
    search.type = 'search';
    search.placeholder = '查找练过的词';
    search.setAttribute('aria-label', search.placeholder);
    const empty = el('p', '没有符合条件的词语。', 'muted');
    empty.hidden = true;
    search.oninput = () => {
      let any = false;
      for (const row of wordTable.tBodies[0].rows) {
        row.hidden = !row.dataset.key.includes(search.value.trim());
        if (!row.hidden) any = true;
      }
      empty.hidden = any;
    };
    tools.append(search);
    page.append(groups, tools, el('p', '同一词语的实词题和虚词题合计，待重练多的排在前面。', 'muted'), wordTable, empty);
  } else {
    page.append(el('p', s.answered ? '当前题库暂无可归类的题目记录。' : '答题后，这里会按词语类型、训练模式和词语列出练习情况。', 'muted'),
      button('去练习', settings, 'light'));
  }
  const foot = el('div', undefined, 'review-line');
  foot.append(el('p', memory ? '本页为临时练习。' : '学习记录只保存在本浏览器。', 'muted'),
    button('清除学习记录', clearRecord, 'link'));
  page.append(foot);
  show(page);
}

function renderQuote(part, index, pair) {
  const {book, title: name} = bank.works[part.work];
  const box = el('div', undefined, 'quotation');
  const source = el('div', undefined, 'source');
  if (pair) source.append(el('b', index ? '乙' : '甲'));
  source.append(title(name) + ' · ' + grade(book));
  if (part.spans.length > 1) source.append(el('span', '高亮 ' + part.spans.length + ' 处', 'mark-count'));
  const p = el('p', undefined, 'quote');
  let cursor = 0;
  for (const [a, b] of part.spans) {
    p.append(part.text.slice(cursor, a), el('mark', part.text.slice(a, b)));
    cursor = b;
  }
  p.append(part.text.slice(cursor));
  box.append(source);
  if (part.lead) box.append(el('p', '上文　' + part.lead, 'muted lead'));
  box.append(p);
  return box;
}

function displaySense(w, sense) {
  return w.labels[sense];
}

function option(q, value) {
  return q.choiceLabels[value];
}

// Convert useful dictionary annotations to short hints. Never print the
// dictionary's reading, part-of-speech column or the whole keyword list.
function wordHint({w, sense, text, spans}) {
  const term = w.term;
  for (const note of w.keywords[sense]) {
    const variant = note.match(/^(?:通假字?：)?(.)?同“?(.)”?$/u);
    if (variant && (!variant[1] || variant[1] === term)) return '“' + term + '”同“' + variant[2] + '”。';
    switch (note) {
      case '意动用法': return '这是意动用法，表达的是当事人对事物的感受。';
      case '形容词使动':
      case '使动用法': {
        const object = text.slice(spans[0][1]).match(/^(其所为|其心志|其筋骨|耳|形|神)/);
        if (object) return '这里是使动用法，受到影响的是“' + object[0] + '”。';
        if (text.includes('富贵不能淫')) return '这里是使动用法，受影响的人“大丈夫”在句中省略了。';
        return '这里是使动用法。';
      }
      case '以（之）为的省略结构': return '“以”和“为”之间省略了“之”。';
      case '置于数量短语之后': return '“许”跟在表示数量的成分后面。';
      case '这里指自我命名': return '“自”表明这个称呼是太守自己取的。';
      case '古今异义（该语境为所述事件后的次日）':
      case '古今异义':
        return {
          儿女: '从“内集”和后文的“兄子”“兄女”可以看出，这里的范围比今天的“儿女”更广。',
          明年: '要从文中所述的那一年往后算。',
          明日: '要从文中所述的那一天往后算。',
          鲜美: '这里描写的是芳草的样子，与食物的味道无关。'
        }[term];
      case '名词作状语':
        return {斗: '“斗”描写溪流转折的形状。', 蛇: '“蛇”描写溪流蜿蜒的样子。', 日: '“日”说明动作发生的频率。'}[term];
      case '方位名词用作动词': return '“上”在这里写事物运动或生长的方向。';
      case '时间次序词的状语性用法': return '把“先”和下文的“后”对照起来看。';
      case '动词用作名词': return '“习”的对象是所传的内容。';
      case '形容词用作名词': return '这里的“湍”指水流本身。';
      case '形容词名词化': return '能“发”的是山野中的植物。';
      case '形容词作动词': return '“广”强调由小到大、由少到多的变化。';
      case '名词作动词':
        if (term === '名') {
          if (text.includes('名之者谁')) return '“名”后面接“之”，与下文的“太守自谓也”相照应。';
          if (text.includes('有仙则名')) return '“则”引出山中有仙之后的结果。';
          if (text.includes('硕师名人')) return '“硕师”与“名人”并列，“名”修饰后面的“人”。';
        }
        return {
          宴: '结合前文陈列的酒菜，理解太守在做什么。',
          将: '“兵”是“将”的宾语，指受到指挥的士兵。',
          步: '“于中庭”交代了这个动作发生的地点。',
          毛: '“不毛”说的是这片土地上草木的生长情况。',
          策: '“策”后面接“之”，这里写的是人对马做的动作。',
          腰: '“腰”和后文的“佩”相照应，都在写人物的装束。',
          过: '“然后能改”说明前面说的是人需要改正的行为。'
        }[term];
    }
  }
}

// For 以, use the highlighted occurrence. The sentence may contain other uses.
function yiHint({text, spans, w, sense, explanation}, correct) {
  if (explanation) return explanation.replace('；', '。').replace('整句意为' + correct + '。', '');
  const after = text.slice(spans[0][1]);
  if (w.labels[sense] === '引出处置对象') {
    const object = after.match(/^(顺|君)为/);
    if (object) return '“以……为……”中，“' + object[1] + '”是“以”引出的对象。';
    if (/^(为底|为贽|分人|咨之)/.test(after)) return '“以”后省略了对象，理解时可以补上“之”。';
    return '“以”引出处置的对象。';
  }
  if (w.labels[sense] === '引出询问、告知等内容') {
    if (after.startsWith('当世之事')) return '“以”后面是先帝询问的内容。';
    if (/^(大事|讨贼兴复之效)/.test(after)) return '“以”后面交代了所托付的具体任务。';
  }
}

function usageHint(part) {
  const {examUsageKey, examClue, explanation} = part;
  if (examClue) return examClue;
  if (!explanation) return '';
  // Keep the quoted evidence, without naming the same answer a second time.
  switch (examUsageKey) {
    case 'pronoun':
      return explanation.replace(/(?:，起指代作用)?，(?:属于|仍是)代词。$/, '。');
    case 'attr':
      return explanation.replace(/，相当于“的”。$/, '。');
    case 'clause': {
      const phrases = explanation.match(/^(.+)中的“之”都?用于主谓之间，取消句子独立性。$/);
      if (!phrases) return explanation.replace(/两处“之”都用于主谓之间，取消句子独立性。$/, '');
      const parts = [...phrases[1].matchAll(/“([^”之]+)之([^”之]+)”/g)];
      if (!parts.length || parts.length !== part.spans.length) return explanation;
      return parts.map(([, subject, predicate]) => '“' + subject + '”是主语，“' + predicate + '”是谓语。').join('');
    }
    case 'object_front':
      return explanation.replace(/“之”标示宾语前置。$/, '');
    case 'rhythm':
      return explanation.replace(/，用于补足音节。$/, '。');
    default: return explanation;
  }
}

function sameFeedbackText(a, b) {
  const normalize = text => text.normalize('NFKC').replace(/[\s\p{P}]/gu, '');
  return normalize(a) === normalize(b);
}

function feedback(q, value) {
  const box = $('#feedback'), pair = q.parts.length === 2;
  const ok = value === q.answer;
  const correct = option(q, q.answer);
  box.hidden = false;
  box.className = ok ? 'right' : 'wrong';
  box.append(el('h2', ok ? '回答正确' : '回答错误'),
    el('p', '正确答案：' + correct, 'definition'), el('h3', '语境解析'));

  q.parts.forEach((part, i) => {
    const {w, sense, examUsageKey, semantic, explanation} = part;
    const label = examUsageKey ? examLabels[examUsageKey] :
      explanation ? semantic : displaySense(w, sense);
    if (pair) box.append(el('p', (i ? '乙句　' : '甲句　') + label, 'definition'));
    let reason = part.reason || usageHint(part);
    if (!reason && w.kind === '实词') reason = wordHint(part);
    if (!reason && !pair && w.term === '以') reason = yiHint(part, correct);
    if (reason && sameFeedbackText(reason, pair ? label : correct)) reason = '';
    box.append(el('p', reason || '这句的解析待核对，可查看词语详情中的教材例句。', 'usage-reason'));
  });
  if (pair) box.append(el('p', '结论　两句' + correct + '。', 'conclusion'));
  const footer = el('div', undefined, 'feedback-footer');
  if (!ok) footer.append(el('span', '已加入错题重练'));
  const a = el('a', '查看“' + q.w.term + '”的词语详情 →', 'link');
  a.href = './#word/' + q.w.id;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.setAttribute('aria-label', a.textContent + '（新标签页）');
  footer.append(a);
  box.append(footer);
}

function question(afterAction = false) {
  const top = window.scrollY;
  template('question');
  const r = state.round, i = r.index;
  const {id, order} = r.queue[i], q = bank.all.get(id);
  const pair = q.parts.length === 2;
  const chosen = r.answers[i], answered = chosen !== undefined;
  $('#mode').textContent = (r.review ? '错题重练' : modes[q.mode]);
  $('#progress').textContent = (i + 1) + ' / ' + r.queue.length;
  $('progress').max = r.queue.length;
  $('progress').value = i + 1;
  const last = r.answers.length === r.queue.length;
  $('#quit').textContent = last ? '查看结果' : '退出练习';
  $('#quit').onclick = () => {
    if (last) return finish();
    confirmAction('结束本轮', memory ? '结束本轮后将返回练习设置。' :
      '暂离会保留本轮进度，下次进入自测时继续。结束本轮只保留已答记录。', () => {
      state.round = null;
      if (save()) settings();
    });
    if (!memory) {
      const pause = button('保存并暂离', () => {
        if (save() && !memory) location.assign('./');
        else $('#dialog').close();
      }, 'light');
      pause.id = 'pause';
      $('#confirm').before(pause);
    }
  };
  const virtual = q.w.kind === '虚词';
  $('.tag').textContent = q.w.kind;
  $('.tag').classList.toggle('virtual', virtual);
  const term = '“' + q.w.term + '”';
  if (q.prompt) {
    $('#prompt').textContent = q.prompt;
  } else if (pair) {
    $('#prompt').textContent = virtual
      ? '两处虚词' + term + '在句中的意义是否相同？'
      : '两处高亮词语' + term + '的意思是否相同？';
  } else {
    $('#prompt').textContent = term + '在句中应理解为？';
  }
  q.parts.forEach((part, j) => $('#quotes').append(renderQuote(part, j, pair)));
  function respond(value) {
    answer(state, q, value);
    if (save()) question(true);
  }
  const actions = $('#actions'), choices = $('#choices');
  if (pair) choices.className = 'pair';
  else if (q.examUsageKey) choices.className = q.options.length === 2 ? 'binary' : 'usage-list';
  order.forEach((v, j) => {
    const b = button('', () => respond(v), 'option');
    b.dataset.value = v;
    b.append(el('span', String.fromCharCode(65 + j)), el('span', option(q, v)));
    if (answered) {
      b.disabled = true;
      if (v === q.answer || v === chosen) {
        b.classList.add(v === q.answer ? 'right' : 'wrong');
        b.append(el('small', v === chosen ? '你的选择' : '正确答案'));
      }
    }
    choices.append(b);
  });
  if (answered) feedback(q, chosen);
  if (answered) {
    const b = button(last ? '查看本轮结果' : '下一题', () => {
      if (last) return finish();
      next(state);
      if (save()) question();
    });
    b.id = 'next';
    actions.append(b);
  }
  if (afterAction) {
    window.scrollTo(0, top);
    $('#feedback').focus({preventScroll: true});
    if (actions.getBoundingClientRect().bottom > innerHeight - 12) {
      if ($('#feedback').offsetHeight + actions.offsetHeight + 56 > innerHeight) {
        $('#feedback').scrollIntoView({block: 'start'});
      } else actions.scrollIntoView({block: 'end'});
    }
  }
}

function finish() {
  const r = state.round;
  const correct = r.queue.reduce((sum, {id}, i) => sum + Number(bank.all.get(id).answer === r.answers[i]), 0);
  next(state);
  if (!save()) return;
  const n = r.queue.length, report = el('section', undefined, 'panel report');
  report.append(el('h1', '本轮练习完成'), el('p', '共完成 ' + n + ' 题', 'muted'),
    el('p', '客观题答对 ' + correct + ' / ' + n + ' 题'));
  const missed = r.queue.filter(({id}, i) => bank.all.get(id).answer !== r.answers[i]).map(({id}) => bank.all.get(id));
  if (missed.length) report.append(button('重练本轮错题 · ' + missed.length + ' 题',
    () => launch(draw(missed, state.settings.count), true)));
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
    if (bank.isolated.length) console.warn('自测位置核验失败，已隔离', bank.isolated, bank.skippedPairs);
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
