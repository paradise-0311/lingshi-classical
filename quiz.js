import {hashes} from './quiz-integrity.js';
import {answer, begin, candidates, check, draw, examLabels, fresh, makeBank, modes, next, restore, storageKey} from './quiz-core.js';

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

function save() {
  if (memory) return true;
  try {
    if (localStorage.getItem(storageKey) !== previous) {
      loadRecord('另一页面更新了进度，已载入最新记录。');
      return false;
    }
    if (previous !== null) localStorage.setItem(backupKey, previous);
    const nextRaw = JSON.stringify(state);
    localStorage.setItem(storageKey, nextRaw);
    previous = nextRaw;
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
      const raw = JSON.stringify(backup);
      localStorage.setItem(storageKey, raw);
      loadRecord('已恢复上次进度。');
    } catch { message('恢复失败，可先使用临时练习。'); }
  }));
  box.append(button('临时练习', () => { state = fresh(bank.version); temporaryMode(); settings(); }, 'light'),
    button('清除学习记录', clearRecord, 'link'));
  show(box);
}

function migrateBackup() {
  // Validate the backup independently. Never rotate a failed primary into it.
  try {
    const raw = localStorage.getItem(backupKey);
    if (!raw || JSON.parse(raw).version === bank.version) return;
    const migrated = restore(raw, bank);
    if (localStorage.getItem(backupKey) === raw && localStorage.getItem(storageKey) === previous) {
      localStorage.setItem(backupKey, JSON.stringify(migrated));
    }
  } catch { /* Leave an unreadable or unwritable backup untouched. */ }
}

function loadRecord(info = '') {
  $('#dialog').close();
  message(info);
  state = fresh(bank.version);
  try { previous = localStorage.getItem(storageKey); }
  catch { temporaryMode(); }
  if (!memory) {
    try {
      if (previous === null) {
        if (localStorage.getItem(backupKey) !== null) return repair();
      } else {
        const restored = restore(previous, bank);
        if (JSON.parse(previous).version !== bank.version) {
          // A migration is a single validated write. Normal save() rotates the
          // backup, which would destroy the independent fallback on failure.
          const raw = JSON.stringify(restored);
          check(localStorage.getItem(storageKey) === previous);
          localStorage.setItem(storageKey, raw);
          previous = raw;
          message('题库已更新。保留累计成绩、设置和有效记录，旧轮次已结束。考查标准变化的题目可重新练习。');
        }
        state = restored;
        migrateBackup();
      }
    }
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
    note.textContent = f.mode === 'meaning' ? '实词专练 · 比较不同课文中的同一个词。' : '虚词专练 · 按题干比较意义或用法。“其”和“之”只比较用法。';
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
      : '答错的题目会保存在这里。';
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
    ['已掌握题目', s.mastered.length], ['待重练', s.wrong.length]
  ]) {
    const cell = el('div');
    cell.append(el('dt', name), el('dd', value));
    stats.append(cell);
  }
  page.append(stats, el('p', '最近练习　' + (s.last ? new Date(s.last).toLocaleString('zh-CN') : '暂无记录')),
    el('p', '所有练习均为选择题。学习记录仅保存在本浏览器。', 'muted'));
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
  box.append(source);
  if (part.lead) box.append(el('p', '上文　' + part.lead, 'muted lead'));
  box.append(p);
  return box;
}

const virtualLabels = {"引出共同参与的对象":"和、同（引出共同参与者）","表并列":"和、并且","表递进":"而且、并且","表将要":"将要、快要","表被动":"被","引出对象":"对、向（引出对象）","引出受益对象":"替、给（表示受益）","表顺承":"然后、接着","表时间限止":"才","人称或指示代词":"指代前文的人或事物","结构助词，的":"的","用于主谓之间，取消句子独立性":"不译（用于主谓之间）","宾语前置的标志":"不译（标示宾语前置）","补足音节":"不译（补足音节）","表感叹":"多么、真是","引出处所或时间":"在……地方或时候","引出起点或来源":"从……（表示起点或来源）","引出趋向":"到……、向……","表原因":"因为、由于","表凭借":"凭、靠","引出工具、方式":"用、拿（表示工具或方式）","表目的":"来、为了","引出身份":"以……的身份","引出处置对象":"把（引出对象）","引出询问、告知等内容":"引出询问、告知或托付的内容","表范围限止":"只、仅","询问事物":"什么、哪件事","询问原因或方式":"为什么、怎么","人称或反身代词":"指代前文的人或事物","指示代词":"这、那","指代其中的一部分":"其中的","表反问":"怎么、难道","表转折":"但是、却","表凭借、顺随":"凭借、顺着","表程度":"很、非常","表反问，怎么":"怎么、难道","表因果":"因此、所以","表已然":"已经","同又，连接整数和零数":"又（连接整数与零数）","表必要":"必须、需要","句末限止语气":"罢了、而已","表时间":"曾经","表承接":"然后、接着","表重复":"又、再","表频率":"常常、总是","表共同":"一起、共同","兼词，指处所":"在这里、到那里","句末语气词":"句末语气（通常不译）","询问处所或方式":"哪里、怎么","表示状态的词尾":"……的样子","表解释":"原来、就是","表推测":"大概、恐怕","表假设":"如果、假如","表让步":"虽然、即使","兼词，之于":"之于","表假设让步":"即使、纵然","引出处所范围":"在……范围内","反身代词":"自己","承上解说":"至于、说到","表修饰":"连接修饰语与动作","引出来源或起点":"从（引出来源或起点）"};
function displaySense(w, sense) {
  const label = w.labels[sense];
  return w.kind === '虚词' ? (virtualLabels[label] || label) : label;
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
    el('p', '正确答案：' + correct, 'definition'));

  const rows = q.parts.map(part => {
    const {w, sense, examUsageKey, explanation, semantic} = part;
    // Only comparisons need two separate definitions. A single already has its answer.
    let label = correct;
    if (pair) {
      label = examUsageKey ? examLabels[examUsageKey] :
        explanation ? semantic : displaySense(w, sense);
    }
    let reason = usageHint(part);
    if (!reason && w.kind === '实词') reason = wordHint(part);
    if (!pair && w.term === '以') reason = yiHint(part, correct);
    if (reason && sameFeedbackText(reason, label)) reason = '';
    return {label, reason};
  });
  const shared = pair && rows[0].reason && rows[0].reason === rows[1].reason;
  rows.forEach(({label, reason}, i) => {
    if (pair) box.append(el('p', (i ? '乙句　' : '甲句　') + label, 'definition'));
    if (reason && !shared) box.append(el('p', reason, 'usage-reason'));
  });
  if (shared) box.append(el('p', '共同依据　' + rows[0].reason, 'usage-reason'));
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
      : '两处加点词语' + term + '的意思是否相同？';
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
      actions.scrollIntoView({block: 'end'});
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
