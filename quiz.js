import {ensureTask,recordAttempt,warmRecommendations} from './recommendation.js?v=4db6959f3e7e';
import {showQuote} from './quote-view.js?v=76f8e211d467';
import {loadBank, loadFailure, reviewable, allowedBooks, localDay, calendar} from './growth.js?v=842cbba34cc0';
import {GrowthStore, key, localNotice, exitTemporary} from './growth-store.js?v=697ac2c16129';
import {brand, homeTitle} from './product.js?v=142';
import {answer, begin, practiceCandidates, mixedDraw, lessonLevel, practiceItem, shortGrade, draw, examLabels, fresh, modes, next, progress} from './quiz-core.js?v=f91f5f651ca6';

import {entry,takeResult} from './handoff.js?v=e861dd9d6830';
import {studyData,lessonName,within} from './study-data.js?v=b7695c2d0783';
const embedded=!!document.querySelector('#home, #drill');
if(!embedded)brand();
let view = new URLSearchParams(location.search).get('view');
let daily = view === 'daily';
let finals;
async function openFinals(back) {
  const {createReview} = await within(import('./term-review.js?v=09bdf93132d9'),16000);
  finals = createReview({bank,books,profile:store.data?.profile,el,button,show,message,
    prepare:async code=>{
      // Wait for a real start, not just a visit to the book menu.
      if(!window.czSlot.current()||store.issue||!store.data||store.temporary||store.changed()||
          localStorage.getItem(window.czSlot.space+'opening.1'))throw Error('unavailable');
      if(store.data.profile)return store.data.profile;
      const {grade,volume}=books.find(b=>b.code===(code==='中考'?'九下':code.replace(/^累计/,'')));
      const at=Date.now();
      const profile={grade,volume,dailyTarget:10,createdAt:at,updatedAt:at,
        learningScope:code.startsWith('累计')||code==='中考'||code==='九下'?'cumulative':'current_volume'};
      await store.save({...store.data,profile});
      if(!window.czSlot.current())throw Error('stale');
      window.czStudy?.('setup_saved',{goal:10});
      return store.data.profile;
    },
    finishEntry:(actions,info,retry)=>{if(!memory&&!store.issue&&store.data?.profile)entry(actions,{...info,rev:store.data.revision},retry)},
    confirmAction,renderQuote,play:(record,afterAction=false)=>{state=record;question(afterAction)}});
  finals.open(back?.code);
}
let home = () => location.assign('./');
if(!embedded)document.title = (view === 'final' ? '期末专项复习' : daily ? '今日学习' : '自主练习') + ' · ' + homeTitle;
const $ = selector => document.querySelector(selector);
let stage = $('#stage');
let bank, state, store, books, memory = false, day, currentTask, dailyRound, busy = false;
let pendingFirst;
function practiceKey(f,cumulative){
  if(f.work!=='')return 'work:'+f.work;
  return cumulative?'through:'+allowedBooks(books,store.data.profile).at(-1):'book:'+f.book;
}
function practiceBatch(f,cumulative,previous){
  const range=allowedBooks(books,store.data.profile);
  const pool=practiceCandidates(bank,f).filter(q=>!cumulative||f.work!==''||
    (q.extra?range.includes(q.focus):q.parts.every(p=>range.includes(bank.works[p.work].book))));
  const last=store.data.practiceLast?.[practiceKey(f,cumulative)];
  return mixedDraw(pool,f.count,{single:f.work!=='',progress:store.data.questionProgress,
    previous:previous||(Array.isArray(last)?last:[])});
}
function recordExit(via){
  if(pendingFirst && pendingFirst.box.isConnected && !busy)
    window.czStudy?.('first_leave',{...pendingFirst.info,via});
}
window.addEventListener('pagehide',()=>recordExit('pagehide'));
document.querySelector('.bar .return')?.addEventListener('click',()=>recordExit('home'));
const title = t => t.startsWith('《') ? t : '《' + t + '》';
const grade = b => b[0] + '年级' + b[1] + '册';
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
  if(!finals && store?.data?.profile?.volume){
    const v=daily && currentTask?.volume || store.data.profile.volume;
    document.documentElement.dataset.volume=v[0]+v.slice(-2,-1);
  }
  const hadSettings = !!stage.querySelector('#start, .report, .practice-result');
  stage.replaceChildren(...children);
  const records = !!stage.querySelector('.history');
  document.title = (records ? '学习记录' : view === 'final' ? '期末专项复习' : daily ? '今日学习' : '自主练习') + ' · ' + homeTitle;
  const back = $('.bar .return');
  if (back && !store?.memoryOnly) {
    const fromSetup = records && (hadSettings || view !== 'history');
    back.textContent = fromSetup ? '练习设置' : '学习首页';
    back.href = fromSetup ? 'quiz.html?view=practice' : './';
    back.onclick = fromSetup ? event => { event.preventDefault(); settings(); } : null;
  }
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
  if (memory) text = localNotice(store) + text;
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

function reloadNotice(text) {
  const page = el('section',undefined,'panel report');
  page.append(el('h1','请重新读取进度'),el('p',text),button('重新读取',()=>location.reload()),
    button('返回学习首页',home,'light'));
  show(page);
}
async function save(attempt, start = false) {
  if (busy) return false;
  busy = true;
  try {
    const g = structuredClone(store.data);
    g.practice = structuredClone(state);
    if (state.round && g.migration?.restart) g.migration.restart = false;
    const now = new Date();
    if (daily && day !== localDay(now)) {
      reloadNotice('已到新的一天，请打开今天的任务。');
      return false;
    }
    const previousCount = store.data.dailyRecords[localDay(now)]?.count || 0;
    const task = await ensureTask(g,bank,store.data.practice,now);
    if (start && task.status === 'ready') {
      task.status = 'started';
      task.startedAt = +now;
    }
    if (attempt) await recordAttempt(g,attempt.id,attempt.correct,now,bank,(daily ? dailyRound : state.round)?.review === true);
    await store.save(g);
    currentTask = task;
    if (attempt) {
      const r = daily ? dailyRound : state.round;
      const mode = r.review ? 'review' : daily ? 'daily' : 'practice';
      const count = g.dailyRecords[localDay(now)].count;
      if (count>previousCount && Array.isArray(task.revisitIds) && task.revisitIds.includes(attempt.id)) {
        window.czStudy?.('revisit_answer',{mode,goal:task.target,store:storageMode()});
      }
      window.czStudy?.('answer',{mode,goal:task.target,store:storageMode(),
        kind:pendingFirst?.info.kind,
        first:r.answers.length===1,last:r.answers.length===r.queue.length,
        credit:count>previousCount?count:0,completed:task.status==='completed'});
    }
    return true;
  } catch (err) {
    window.czStudy?.('save_error');
    reloadNotice(err.message);
    return false;
  } finally { busy = false; }
}
function storageMode() {
  return store.memoryOnly?'memory':store.temporary?'temporary':'local';
}
function clearRecord() {
  confirmAction('清除练习统计','将清除本版练习统计、错题和练习轮次。每日进度、成长记录和升级前的原始数据仍保留。', async () => {
    state = fresh(bank.version);
    if (await save()) settings();
  });
}
function dailyQuestion() {
  const t = currentTask;
  const i = t.questionIds.findIndex(id => !t.completedIds.includes(id));
  if (i === -1) return dailySummary();
  dailyRound = {index:0,queue:[{id:t.questionIds[i],order:t.orders[i]}],answers:[],review:false};
  question();
}
function retryToday(picks) {
  // Daily corrections share the answer history but never replace a paused practice round.
  const review = {round:null};
  begin(review,picks,true);
  dailyRound = review.round;
  question(false,true);
}
function imprint(clear,corrected=false){
  const stamp=el('div',undefined,corrected?'imprint corrected':'imprint');
  stamp.setAttribute('aria-hidden','true');
  stamp.append(el('span',corrected?'精益求精':clear?'一气呵成':'温故知新','seal'),el('span',undefined,'ink-flecks'));
  return stamp;
}
function dailyScore(t,missed) {
  const top = el('div',undefined,'daily-finish');
  top.append(el('h1',t.target ? '今日学习完成' : '今日暂无可练题目'));
  if (t.target) {
    top.append(imprint(!missed.length,!missed.length&&t.correctCount<t.target&&!t.archivedCount));
  }
  return top;
}
function dailyVocabulary(questions,missed) {
  const section = el('section',undefined,'daily-vocabulary');
  const heading = el('h2','今日所学');
  const words = new Map(), weak = new Set(), focus = new Map();
  for (const q of questions) {
    // A comparison covers several examples. Its result alone cannot tell which sense was missed.
    const terms = new Set();
    for (const part of q.parts) {
      const term = part.w.term;
      terms.add(term);
      if (!words.has(term)) words.set(term,[]);
      const gloss = q.mode === 'single' ? option(q,q.answer) : part.semantic;
      if(part.anchor)words.get(term).push({part:part.anchor,gloss});
      words.get(term).push({part,gloss});
    }
    if (!missed.includes(q)) continue;
    const label = [...terms].join('、');
    if (terms.size === 1) weak.add(label);
    if (!focus.has(label)) focus.set(label,new Set());
    focus.get(label).add(q.mode === 'single' ? option(q,q.answer) : formNames[q.form] || modes[q.mode]);
  }
  const list = el('div',undefined,'daily-terms');
  const examples = el('div',undefined,'daily-examples');
  examples.id = 'daily-examples';
  examples.hidden = true;
  let active;
  for (const [term,items] of words) {
    const pick = button(term,() => {
      active?.setAttribute('aria-expanded','false');
      const closing = active === pick;
      active = closing ? null : pick;
      examples.hidden = closing;
      examples.replaceChildren();
      if (closing) return;
      pick.setAttribute('aria-expanded','true');
      for (const {part,gloss} of items) {
        const row = el('div',undefined,'review-line-item');
        const text = el('p'), source = el('small',part.source || title(bank.works[part.work].title));
        showQuote(text,source,part);
        row.append(el('b',term+' · '+gloss),source,text);
        examples.append(row);
      }
    },weak.has(term) ? 'needs-work' : 'learned-term');
    if(term.length>1)pick.classList.add('phrase');
    pick.setAttribute('aria-expanded','false');
    pick.setAttribute('aria-controls',examples.id);
    if (weak.has(term)) pick.setAttribute('aria-label',term+'，还需巩固');
    list.append(pick);
  }
  section.append(heading,list,examples);
  if (focus.size) {
    const area = el('section',undefined,'daily-focus');
    area.append(el('h3','还需巩固'));
    const entries = el('ul');
    for (const [term,labels] of focus) {
      const row = el('li');
      row.append(el('b',term),el('span',[...labels].join('、')));
      entries.append(row);
    }
    area.append(entries);
    section.append(area);
  } else if (currentTask.correctCount < currentTask.target && !currentTask.archivedCount &&
      questions.every(q => store.data.questionProgress[q.id]?.lastResult)) {
    heading.append(el('span','错题已订正'));
  }
  return section;
}
function dailySummary(restored=false) {
  const t = currentTask, box = el('section',undefined,'panel daily-summary');
  if (t.target&&!restored) window.czStudy?.('daily_result',{mode:'daily',goal:t.target,store:storageMode()});
  const questions = t.completedIds.map(id => bank.all.get(id));
  const missed = questions.filter(q => {
    const progress = store.data.questionProgress[q.id];
    return progress ? !progress.lastResult : state.wrong.includes(q.id);
  });
  box.append(dailyScore(t,missed));
  if (questions.length) box.append(dailyVocabulary(questions,missed));
  const actions = el('div',undefined,'daily-actions');
  if (missed.length) actions.append(button('重练今日错题',() => retryToday(missed)));
  actions.append(button('返回学习首页',home,missed.length ? 'light' : 'solid'));
  if(t.target&&t.status==='completed'&&!memory&&!store.issue){
    if(window.czSlot.active)actions.append(button('我的成绩',()=>location.assign('./rank.html'),'link'));
    entry(actions,{kind:'daily',created:store.data.profile.createdAt,rev:store.data.revision,
      completed:t.completedAt+'-'+missed.length},missed.length?actions.firstChild:null);
  }
  box.append(actions);
  show(box);
}
async function loadRecord(info = '') {
  window.czDialogs?.();
  $('#dialog')?.close();
  if (!store.memoryOnly) await store.open();
  memory = store.temporary;
  const back=embedded?undefined:takeResult();
  if(back===null)return location.replace(window.czSlot.active?'./quiz.html?view=history':'./');
  if (view === 'final') return openFinals(back);
  if (store.issue || !store.data?.profile) {
    window.czStudy?.(store.issue?'storage_issue':'quiz_no_profile');
    return location.replace('./');
  }
  message(store.data.migration?.restart ? '版本更新后原练习需重新开始，已答成绩已保留。' : info);
  state = structuredClone(store.data.practice);
  day = localDay();
  currentTask = store.data.dailyTasks[day];
  if(back){
    if(daily&&back.kind==='daily'&&currentTask?.status==='completed')return dailySummary(true);
    const {ids,kind}=back;
    if((kind==='practice'||kind==='review')&&!state.round&&Array.isArray(ids)&&ids.length&&
        ids.every(id=>bank.all.has(id)&&state.wrong.concat(state.mastered).includes(id))){
      const missed=ids.filter(id=>state.wrong.includes(id)).map(id=>bank.all.get(id));
      return practiceResult({review:kind==='review',pending:!!back.pending,queue:ids.map(id=>({id}))},missed);
    }
    return location.replace(window.czSlot.active?'./quiz.html?view=history':'./');
  }
  if (view === 'history') return historyPage();
  if (daily && (!currentTask || currentTask.status === 'ready')) {
    if (!await save(null,daily)) return;
  }
  if (daily) return dailyQuestion();
  if (state.round) {
    if (view === 'review' && !state.round.review) {
      const box = el('section',undefined,'panel report');
      box.append(el('h1','还有未完成的自主练习'),button('继续原练习',()=>question()));
      if (reviewPicks().length) box.append(button('结束原练习，开始重练',() => {
        state.round = null;
        launch(reviewPicks(),true);
      },'light'));
      else box.append(el('p','暂无待重练的题目。'));
      return show(box);
    }
    return question();
  }
  if (view === 'review') {
    const picks = reviewPicks();
    if (picks.length) return launch(picks,true);
    message('暂无待重练的题目，可以先做自主练习。');
  }
  settings();
}

function reviewPicks() {
  return draw(reviewable(bank,state,store.data.profile), state.settings.count);
}

async function launch(picks, review = false) {
  if (!picks.length || busy) return;
  if (state.round) {
    confirmAction('结束原练习并重练','原练习还有未完成的题目。结束后保留已答成绩，取消可继续原练习。', () => {
      state.round = null;
      launch(picks, review);
    });
    return;
  }
  if(!review){
    if($('#grade'))store.data.practiceScope=$('#grade').value==='cumulative'?'cumulative':'custom';
    store.data.practiceForm='';
    const key=practiceKey(state.settings,store.data.practiceScope==='cumulative');
    store.data.practiceLast={...store.data.practiceLast,[key]:picks.map(q=>q.id)};
  }
  begin(state, picks, review);
  bank.explain?.(picks[0])?.catch(()=>{});
  if (await save()) question(false,true);
}

function settings() {
  template('settings');
  window.czStudy?.('practice_open',{mode:'practice',store:storageMode()});
  const f=state.settings,range=allowedBooks(books,store.data.profile);
  const selection=store.data.practiceScope;
  const follow=selection==='profile'||(!selection&&!f.book&&!f.work);
  let cumulative=range.length>1&&(selection==='cumulative'||follow);
  if(follow){f.book=cumulative?'':range[0];f.work=''}
  f.mode='mixed';f.kind='混合';
  const bookSelect=$('#grade'),workSelect=$('#work'),start=$('#start'),amount=$('#amount');
  if(range.length>1)bookSelect.add(new Option('跨册 · 至'+range.at(-1),'cumulative'));
  for(const {code} of books)bookSelect.add(new Option(grade(code),code));
  bookSelect.value=cumulative?'cumulative':f.book;
  function workList(){
    workSelect.replaceChildren(new Option('全部课文',''));
    bank.works.forEach((w,i)=>{
      if(cumulative?range.includes(w.book):!f.book||w.book===f.book)workSelect.add(new Option(title(w.title),i));
    });
    workSelect.value=f.work;
    if(workSelect.selectedIndex<0)workSelect.value=f.work='';
  }
  bookSelect.onchange=()=>{
    cumulative=bookSelect.value==='cumulative';
    f.book=cumulative?'':bookSelect.value;
    f.work='';workList();update();
  };
  workSelect.onchange=()=>{f.work=workSelect.value;update()};
  $('#history').onclick=historyPage;
  const sizes=amount.querySelectorAll('button');
  for(const b of sizes)b.onclick=()=>{f.count=Number(b.dataset.size);update()};
  let planned;
  start.onclick=()=>launch(planned);
  function update(){
    const one=f.work!=='';
    amount.parentElement.hidden=one;
    amount.hidden=one;
    for(const b of sizes)b.setAttribute('aria-pressed',String(Number(b.dataset.size)===f.count));
    planned=practiceBatch(f,cumulative);
    start.disabled=!planned.length;
    start.textContent=planned.length?'开始练习 · '+planned.length+' 题':'暂无可练题目';
  }
  workList();update();
}

// Counts for all attempts and each question's latest result have different denominators.
function percentage(correct, total) {
  return total ? Number((100 * correct / total).toFixed(1)) + '%' : '—';
}

function practiceTime(ms, now) {
  const when = new Date(ms), yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const prefix = localDay(when) === localDay(now) ? '今天' :
    localDay(when) === localDay(yesterday) ? '昨天' :
    (when.getFullYear() === now.getFullYear() ? '' : when.getFullYear()+'年') +
      (when.getMonth()+1)+'月'+when.getDate()+'日';
  const time = el('time', prefix+' '+when.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  time.dateTime = when.toISOString();
  return time;
}

function historyOverview(s, available, now) {
  const box = el('section', undefined, 'history-overview');
  const intro = el('div', undefined, 'history-intro');
  intro.append(el('h1','学习记录'));
  const last = el('p', undefined, 'last-practice');
  if (s.last) last.append('最近练习　',practiceTime(s.last,now));
  if (s.last) intro.append(last);
  box.append(intro);

  const overview = el('div', undefined, 'summary-stats');
  if (s.answered) {
    const stats = el('dl');
    const rate = percentage(s.correct,s.answered);
    for (const [name,value] of [['累计答题',s.answered],['累计正确率',rate],['待重练',available.size]]) {
      const cell = el('div');
      const num = el('dd',String(value));
      if (String(value).length >= 5) num.className = 'compact';
      cell.append(el('dt',name),num);
      stats.append(cell);
    }
    overview.append(stats);
  }
  const archive = store.data.migration?.retired;
  const info = el('details',undefined,'history-info');
  const toggle = el('summary','统计详情');
  const notes = el('div',undefined,'details-text');
  if (s.answered) {
    notes.append(el('p','累计答对 '+s.correct+' 题，完成 '+s.completed+' 轮练习。累计正确率包含重复作答。'),
      el('p','按题型、词类统计时，每道题只计最后一次的结果。最近一次答对 '+s.mastered.length+' 题，答错 '+s.wrong.length+' 题。'));
  }
  notes.append(el('p','每周目标为 5 天。完成当天的全部任务就算达标，周历只显示计入每日任务的题数。'),
    el('p','重练只抽取当前范围内的错题。每轮最多 '+s.settings.count+' 题，同一句原文只出现一次。'));
  if (s.wrong.length > available.size) notes.append(el('p','另有 '+(s.wrong.length-available.size)+' 道错题暂不在当前可重练范围内。'));
  if (archive && (archive.wrong.length || archive.mastered.length)) {
    notes.append(el('p','已归档的旧题中，最近答对 '+archive.mastered.length+' 题，答错 '+archive.wrong.length+' 题。'));
  }
  info.append(toggle,notes);
  const controls = el('div',undefined,'record-controls');
  controls.append(info);
  if (available.size) {
    const retry = button('错题重练', () => launch(reviewPicks(),true), 'solid retry-now');
    retry.id = 'review-all';
    controls.append(retry);
  }
  if (s.round) controls.append(button('继续原练习',()=>question(),'link resume-practice'));
  if (s.answered || s.round || archive?.wrong.length || archive?.mastered.length) overview.append(controls);
  box.append(overview);
  return box;
}

function weekPanel(now) {
  const g = store.data, today = localDay(now);
  const firstDay = localDay(new Date(g.profile.createdAt));
  const box = el('section',undefined,'week-panel');
  box.id = 'week';
  const header = el('div',undefined,'record-heading');
  const {week, weekCount, streak, longest, total} = calendar(g.dailyRecords,now);
  const target = el('span',weekCount ? '已达标 '+weekCount+' 天 · 目标 5 天' : '本周目标 5 天');
  target.id = 'weekly';
  header.append(el('h2','本周学习'),target);
  const days = el('ol');
  days.id = 'days';
  week.forEach((d,i) => {
    const r = g.dailyRecords[d], future = d > today, unknown = d < firstDay && !r;
    const item = el('li',undefined,r?.valid ? 'achieved' : r?.count ? 'participated' : '');
    if (d === today) item.setAttribute('aria-current','date');
    const weekday = '周'+'一二三四五六日'[i];
    const stamp = el('time',String(Number(d.slice(-2))));
    stamp.dateTime = d;
    const label = d+' '+weekday+' '+(future ? '尚未开始' : unknown ? '暂无记录' : (r?.count || 0)+' 题，'+(r?.valid ? '已达标' : '未达标'));
    item.title = label;
    item.setAttribute('aria-label',label);
    item.append(el('span',weekday),stamp,el('small',!future && r?.count ? r.count+'题' : '—'));
    days.append(item);
  });
  box.append(header,days);
  const record = g.dailyRecords[today];
  if (record?.target) {
    const action = record.valid ? '查看成果' : record.count ? '继续学习' : '开始学习';
    const row = button('', () => {
      if (store.memoryOnly) return temporaryPractice('daily',store,bank,books,home);
      location.assign('quiz.html?view=daily');
    },'daily-link');
    const label = el('span',record.valid ? '今日目标已达成' : record.count ? '今日已完成 ' : '今日目标 ');
    if (!record.valid) label.append(el('b',record.count ? record.count+' / '+record.target : String(record.target)), ' 题');
    row.append(label,el('span',action,'record-go'));
    box.append(row);
  }
  if (total) {
    const streaks = el('div',undefined,'streaks');
    for (const [label,count] of [['连续达标',streak],['历史最长',longest],['累计达标',total]]) {
      const span = el('span',label+' ');
      span.append(el('b',String(count)),' 天');
      streaks.append(span);
    }
    box.append(streaks);
  }
  return box;
}

function retryLink(label, ready, text) {
  const retry = button(text, () => launch(draw(ready,state.settings.count),true), 'record-go');
  retry.setAttribute('aria-label','重练“'+label+'”的错题，共 '+ready.length+' 题可练');
  return retry;
}

function practiceBreakdown({training,kinds}, available) {
  const section = el('section',undefined,'practice-breakdown');
  const top = el('div',undefined,'record-heading');
  const tabs = el('div',undefined,'record-tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','选择统计分类');
  const list = el('ul',undefined,'record-bars');
  top.append(el('h2','自主练习'),tabs);
  function display(scope) {
    list.dataset.group = scope;
    list.replaceChildren();
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.scope === scope));
    const byMode = scope === 'mode';
    for (const key of byMode ? Object.keys(practiceNames) : ['实词','虚词','综合']) {
      const row = (byMode ? training : kinds).get(key);
      if(!row&&!Object.hasOwn(modes,key)&&!['实词','虚词'].includes(key))continue;
      const label = byMode ? practiceNames[key] : key;
      const item = el('li');
      item.dataset.key = key;
      const correct = row?.mastered || 0, wrong = row?.wrong || [], count = correct + wrong.length;
      const ready = wrong.filter(q=>available.has(q));
      const content = el('div',undefined,'record-track');
      const number = el('span',count ? '最近答对 '+correct+'/'+count+' 题' : '还没练过','record-count');
      content.append(el('b',label),number);
      if (count) {
        const meter = el('progress');
        meter.max = count;
        meter.value = correct;
        meter.setAttribute('aria-label',label+'最近一次答对的题目占比');
        const rate = percentage(correct,count);
        meter.setAttribute('aria-valuetext',rate);
        content.append(meter,el('span',rate,'record-percent'));
      }
      item.append(content);
      if (ready.length) item.append(retryLink(label,ready,'重练'));

      list.append(item);
    }
  }
  for (const [scope,label] of [['mode','按题型'],['kind','按词类']]) {
    const tab = button(label,()=>display(scope),'record-tab');
    tab.dataset.scope = scope;
    tabs.append(tab);
  }
  display('mode');
  section.append(top,list);
  return section;
}

function historyPage() {
  window.czStudy?.('history_open',{store:storageMode()});
  const s = state, now = new Date(), breakdown = progress(s,bank);
  const available = new Set(reviewable(bank,s,store.data.profile));
  const page = el('section',undefined,'history');
  page.append(historyOverview(s,available,now));
  const body = el('div',undefined,'record-body');
  body.append(weekPanel(now));
  page.append(body);
  if (breakdown.training.size) body.append(practiceBreakdown(breakdown,available));
  else {
    const empty = el('section',undefined,'no-practice');
    empty.append(el('h2','自主练习'));
    if(s.answered)empty.append(el('p','当前题库暂无可归类的题目记录。','muted'));
    if (!s.round) empty.append(button('去自主练习',settings,'record-go'));
    page.append(empty);
  }
  const foot = el('footer', undefined, 'record-footer');
  if(memory || store.memoryOnly)foot.append(el('span',localNotice(store)));
  else if(!window.czSlot.active)foot.append(el('span','游客记录只保存在当前浏览器，清除数据后会丢失。'));
  else {
    const link=el('a',window.czSlot.syncLabel||'查看同步状态');
    link.href='./account.html';
    link.id='record-sync';
    link.setAttribute('aria-live','polite');
    foot.append(link);
  }

  if (s.answered || s.completed || s.round) foot.append(button('清除练习统计',clearRecord,'link'));
  if(window.czSlot.active)foot.append(button('我的成绩',()=>location.assign('./rank.html'),'link'));
  if (memory) foot.append(button('退出临时练习',exitTemporary,'link'));
  page.append(foot);
  show(page);
}

function renderQuote(part, index, pair) {
  const {book, title: name} = bank.works[part.work];
  const box = el('div', undefined, 'quotation');
  const source = el('div', undefined, 'source');
  if (pair) source.append(el('b', index ? '乙' : '甲'));
  source.append(part.source ? '课外 · '+part.source : title(name)+' · '+book);
  if (part.spans.length > 1) source.append(el('span', '高亮 ' + part.spans.length + ' 处', 'mark-count'));
  const p = el('p', undefined, 'quote');
  showQuote(p,source,part);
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

function verdict(ok, correct) {
  const box = $('#feedback');
  box.hidden = false;
  box.className = ok ? 'right' : 'wrong';
  const row = el('div', undefined, 'grade-line');
  row.append(el('h2', ok ? '正确' : '错误', 'grade ' + (ok ? 'pass' : 'miss')));
  if (!ok) row.append(el('span', '正确答案：' + correct, 'answer-key'));
  box.append(row);
  return box;
}

function feedback(q, value) {
  const correct = option(q, q.answer);
  const box = verdict(value === q.answer, correct), pair = q.parts.length === 2;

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
  if(q.transfer)box.append(renderQuote(q.parts[0].anchor,0,false));
  const footer = el('div', undefined, 'feedback-footer');
  const a = el('a', '查看“' + q.w.term + '”的词条', 'link');
  a.href = './#word/' + q.w.id;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.setAttribute('aria-label', a.textContent + '（新标签页）');
  footer.append(a);
  box.append(footer);
}

const formNames = {sense:'看句辨义', match:'例句匹配', odd:'四句选异', groups:'综合辨析'};

function excerpt(p) {
  const node = el('span', undefined, 'excerpt');
  const [[a,b]] = p.spans;
  node.append(p.display.slice(0,a), el('mark',p.display.slice(a,b)),p.display.slice(b));
  return node;
}
function trainingPrompt(q) {
  const direction = q.different ? '不同' : '相同';
  const term = '“' + q.w.term + '”';
  const aspect = q.w.term === '其' ? '译法' : q.w.term === '而' ? '用法' :
    q.w.term === '之' ? '用法' : '意义和用法';
  const prompt = q.prompt || ({
    sense: '句中' + term + '是什么意思？',
    match: '哪句中' + term + '的' + aspect + '与例句' + direction + '？',
    odd: '哪句中' + term + '的' + aspect + '与其余三项不同？',
    groups: '哪一组中加点词的意义和用法' + direction + '？'
  })[q.form];
  for (const chunk of prompt.split(/(相同|不同|一样)/)) {
    $('#prompt').append(/^(相同|不同|一样)$/.test(chunk) ? el('strong',chunk) : chunk);
  }
  if (q.form === 'sense' || q.form === 'match') {
    const quote = el('div',undefined,'quotation example');
    if (q.form === 'match') quote.append(el('b','例句'));
    quote.append(excerpt(q.parts[0]));
    $('#quotes').append(quote);
  }
}
function trainingOption(q, i) {
  if (q.form === 'sense') return el('span',q.choiceLabels[i]);
  if (q.form !== 'groups') return excerpt(q.parts[i + Number(q.form === 'match')]);
  const pair = el('span',undefined,'parallel');
  pair.append(excerpt(q.parts[2*i]),excerpt(q.parts[2*i+1]));
  return pair;
}
function explainOption(q, i) {
  if (q.notes) return q.notes[i];
  if (q.form === 'groups') {
    const [a,b] = q.parts.slice(i*2,i*2+2);
    const gloss = p => ['而','之'].includes(p.w.term) || p.semantic.startsWith('引出')
      ? p.semantic : '“' + p.semantic + '”';
    return '“' + a.w.term + '”' + (a.semantic === b.semantic ?
      '相同，两处都是' + gloss(a) + '。' : '不同，前者是' + gloss(a) + '，后者是' + gloss(b) + '。');
  }
  const p = q.parts[i + Number(q.form === 'match')];
  return p.semantic + '。' + p.reason;
}
function explainTraining(q, chosen, order) {
  const box = verdict(chosen === q.answer, 'ABCD'[order.indexOf(q.answer)]);
  if (q.form === 'sense') {
    box.append(el('p',q.notes[q.answer],'usage-reason'));
    const details = el('details',undefined,'other-options');
    details.append(el('summary','其余选项'));
    order.forEach((v,i) => {
      if (v !== q.answer) details.append(el('p','ABCD'[i] + '　' + q.choiceLabels[v] + '　' + q.notes[v],'usage-reason'));
    });
    box.append(details);
    return;
  }
  if (q.form === 'match' && !q.notes) {
    box.append(el('p','例句　' + q.parts[0].semantic + '。' + q.parts[0].reason,'usage-reason'));
  }
  order.forEach((v,i) => {
    const row = el('p',undefined,'usage-reason rationale');
    row.append(el('b','ABCD'[i]),el('span',explainOption(q,v)));
    box.append(row);
  });
}

const practiceNames={...modes,short:'直接释词',infer:'推义与迁移',error:'注释辨误',flex:'词类活用'};
function marked(value){
  const fragment=document.createDocumentFragment();
  const chunks=value.split(/\[([^\]]+)\]/g);
  chunks.forEach((part,index)=>fragment.append(index%2?el('mark',part):part));
  return fragment;
}
function sourceName(k){
  return typeof k==='number'?title(bank.works[k].title):k;
}
function extraPrompt(q){
  const x=q.extra;
  $('.paper').classList.add('new-practice');
  $('.tag').hidden=true;
  $('#prompt').append(marked(x.ask));
  for(const [src,text] of x.quotes){
    const holder=el('div',undefined,'quotation'),p=el('p',undefined,'quote');
    p.append(marked(text));
    holder.append(el('div',sourceName(src),'source'),p);
    $('#quotes').append(holder);
  }
}
function extraSources(box,x,order){
  if(!x.sources&&!x.quotes.length&&x.work<39)box.append(el('p',sourceName(x.work),'source'));
  if(!x.sources)return;
  const names=order.map(v=>[...new Set(x.sources[v].map(sourceName))].join('、'));
  const text=new Set(names).size===1?names[0]:names.map((s,i)=>'ABCD'[i]+'　'+s).join('　');
  box.append(el('p',text,'source extra-sources'));
}
function extraFeedback(q,value,order){
  const x=q.extra,correct=x.reference||x.choices[q.answer].replace(/[\[\]]/g,'');
  let box;
  if(value===-1){
    box=$('#feedback');box.hidden=false;box.className='pending-meaning';
    box.append(el('p','暂未识别，不计对错。','usage-reason'),el('p','参考答案：'+correct,'definition'));
  }else{
    box=verdict(value===q.answer,correct);
    if(x.reference&&value===q.answer)box.append(el('p',x.reference,'definition'));
  }
  box.append(el('p',x.why,'usage-reason'));
  extraSources(box,x,order);
}
function shortField(q,choices,respond){
  const form=el('form',undefined,'short-form'),field=el('input'),submit=el('button','提交','solid');
  field.type='text';field.required=true;field.maxLength=60;field.placeholder='输入词义';
  field.setAttribute('aria-label','输入词义');field.autocomplete='off';field.enterKeyHint='done';
  submit.type='submit';submit.disabled=true;
  field.oninput=()=>{submit.disabled=!field.value.trim()};
  form.onsubmit=e=>{
    e.preventDefault();
    if(submit.disabled||!field.value.trim())return;
    const result=shortGrade(q.extra,field.value);
    submit.disabled=field.disabled=true;
    respond(result);
  };
  form.append(field,submit);
  choices.append(form);
}
function extraMistake(q,item){
  const x=q.extra;
  const answer=el('h2');answer.append(marked(x.reference||x.choices[q.answer]));
  item.append(answer);
  for(const [src,text] of x.quotes){
    const p=el('p',undefined,'line-text');p.append(marked(text));
    item.append(p,el('span',sourceName(src),'attribution'));
  }
  item.append(el('p',x.why,'choice-reason'));
  if(x.sources)item.append(el('span',[...new Set(x.sources[q.answer].map(sourceName))].join('、'),'attribution'));
  return item;
}

function question(afterAction = false, newRound = false) {
  const top = window.scrollY;
  template('question');
  const r = daily ? dailyRound : state.round, i = r.index;
  const {id, order} = r.queue[i], q = bank.all.get(id);
  const chosen = r.answers[i], answered = chosen !== undefined;
  const mode = q.extra?practiceNames[q.mode]:q.transfer?'课外迁移':formNames[q.form] || modes[q.mode];
  $('#mode').textContent = r.review ? '错题重练' : mode;
  $('#progress').textContent = (i + 1) + ' / ' + r.queue.length;
  const meter = stage.querySelector('progress');
  meter.max = r.queue.length;
  meter.value = i + 1;
  const correcting = daily && r.review;
  const last = daily && !correcting ? currentTask.status === 'completed' : r.answers.length === r.queue.length;
  if (correcting) {
    $('#mode').textContent = '今日错题重练';
  } else if (daily) {
    const n = store.data.dailyRecords[day].count;
    if (!n && !answered && !q.form && q.mode==='single')
      $('.practice').classList.add('opening');
    const revisit = Array.isArray(currentTask.revisitIds) && currentTask.revisitIds.includes(id);
    $('#mode').textContent = revisit ? '昨日复习 · 换句辨义' : '今日学习 · ' + mode;
    $('#progress').textContent = (answered ? n : n+1) + ' / ' + currentTask.target;
    meter.max = currentTask.target;
    meter.value = n;
  }
  $('#quit').textContent = last ? '查看结果' : '退出练习';
  if (daily && !last) $('#quit').textContent = correcting ? '返回结果' : '暂离';
  function leaveDaily() {
    if (correcting && last) window.czStudy?.('review_result',{mode:'review'});
    return last || correcting ? dailySummary() : home();
  }
  $('#quit').onclick = () => {
    if (busy) return;
    if (daily && !last) recordExit('quit');
    if (daily) return leaveDaily();
    if (last) return finish();
    confirmAction('结束本轮', memory ? '结束本轮后将返回练习设置。' :
      '暂离会保留本轮进度，下次进入自主练习时继续。结束本轮只保留已答记录。', async () => {
      recordExit('quit');
      state.round = null;
      if (await save()) settings();
    });
    if (!memory) {
      const pause = button('保存并暂离', async () => {
        if (await save() && !memory) {recordExit('quit');location.assign('./')}
        else $('#dialog').close();
      }, 'light');
      pause.id = 'pause';
      $('#confirm').before(pause);
    }
  };
  if (finals) {
    $('#mode').textContent = finals.heading(i);
    $('#quit').textContent = last ? '查看结果' : '暂离';
    $('#quit').onclick = finals.leave;
  }
  async function respond(value) {
    if (busy || answered || !choices.isConnected) return;
    if (!finals && pendingFirst?.box===choices) window.czStudy?.('first_tap',pendingFirst.info);
    for (const b of choices.children) b.disabled = true;
    if (finals) return finals.submit(q,value);
    // Keep the paused normal round separate. The daily queue uses the same
    // core answer function, and counts one completed session at the end.
    const paused = state.round, completed = state.completed, before = state.correct;
    if (daily) state.round = dailyRound;
    answer(state,q,value);
    if (daily) {
      state.round = paused;
      if (!correcting && store.data.dailyRecords[day].count + 1 < currentTask.target) state.completed = completed;
    }
    if (await save(value===-1?null:{id:q.id,correct:state.correct > before})) {
      if(!memory&&value!==-1)window.czScore?.bank(q,value,r.review?'review':daily?'daily':'practice');
      question(true);
    }
  }
  const actions = $('#actions'), choices = $('#choices');
  presentPractice(q,order,chosen,choices,respond);
  pendingFirst=undefined;
  if (!answered && !finals) {
    const info={mode:r.review?'review':daily?'daily':'practice',kind:q.form||q.mode,
      goal:currentTask.target,store:storageMode(),first:newRound};
    pendingFirst={box:choices,info};
    window.czStudy?.('ready',info);
  }
  if (finals && answered) finals.context(q,$('#feedback'));
  if (answered) {
    const b = button(last ? (daily ? '查看今日结果' : '查看本轮结果') : '下一题', async () => {
      if (busy) return;
      if (finals) return finals.advance();
      if (correcting) {
        if (last) return leaveDaily();
        dailyRound.index++;
        return question();
      }
      if (daily) return dailyQuestion();
      if (last) return finish();
      next(state);
      if (await save()) question();
    });
    b.id = 'next';
    actions.append(b);
  }
  if (afterAction) {
    if (answered) $('.practice').classList.add('just-graded');
    window.scrollTo(0, top);
    $('#feedback').focus({preventScroll: true});
    if (actions.getBoundingClientRect().bottom > innerHeight - 12) {
      if ($('#feedback').offsetHeight + actions.offsetHeight + 56 > innerHeight) {
        $('#feedback').scrollIntoView({block: 'start'});
      } else actions.scrollIntoView({block: 'end'});
    }
  }
}

function mistakeWord(q){
  return q.form==='groups'?q.parts[q.answer*2].w.term:(q.parts[0].phrase||q.w.term);
}
function mistake(q,showWord) {
  const item=el('article',undefined,'mistake');
  if(q.extra)return extraMistake(q,item);
  const head=el('h2');
  if(showWord)head.append(el('b',mistakeWord(q)));
  const compare=q.mode!=='single';
  if(!compare)head.append(el('span',option(q,q.answer)));
  else if(q.mode==='meaning')head.append(el('span',q.choiceLabels[q.answer]));
  else head.append(el('span',formNames[q.form]));
  item.append(head);
  function line(part,gloss){
    const box=el('div',undefined,'result-example'), text=el('p',undefined,'line-text');
    const by=el('span',part.source?'课外 · '+part.source:title(bank.works[part.work].title),'attribution');
    showQuote(text,by,part);
    box.append(text,by);
    if(gloss)box.append(el('strong',part.semantic));
    item.append(box);
  }
  if(q.transfer)line(q.parts[0].anchor,false);
  if(q.form&&compare){
    const start=q.form==='groups'?2*q.answer:q.answer+Number(q.form==='match');
    if(q.form==='match')line(q.parts[0],true);
    line(q.parts[start],false);
    if(q.form==='groups')line(q.parts[start+1],false);
    const reason=el('p',undefined,'choice-reason');
    item.append(reason);
    fillNotes(q,reason,()=>{reason.textContent=explainOption(q,q.answer)});
  }else for(const part of q.parts)line(part,compare);
  return item;
}

async function finish(){
  if(busy||!state.round)return;
  const r=state.round;
  const missed=r.queue.filter(({id},i)=>r.answers[i]!==-1&&bank.all.get(id).answer!==r.answers[i]).map(({id})=>bank.all.get(id));
  next(state);
  if(!await save())return;
  window.czStudy?.(r.review?'review_result':'practice_result',{mode:r.review?'review':'practice'});
  practiceResult(r,missed);
}
function practiceResult(r,missed){
  const clear=!missed.length,pending=r.pending||r.answers?.includes(-1),corrected=clear&&r.review&&!pending;
  const report=el('section',undefined,'term-result seven-result landing practice-result');
  const sheet=el('div',undefined,'endpaper '+(clear?'scroll':'paired'));
  const art=el('div',undefined,'title-art'), body=el('div',undefined,'end-body');
  art.append(el('h1',corrected?'错题已订正':clear&&!pending?'本轮全对':r.review?'重练完成':'本轮练习完成'),imprint(clear&&!pending,corrected));
  const actions=el('div',undefined,'finish-actions'),row=el('div',undefined,'finish-line');
  if(!clear){
    const list=el('div',undefined,'mistakes compare'), active=el('div');
    const words=missed.map(mistakeWord), tabs=[];
    const simple=words.length<=3&&new Set(words).size===words.length&&words.every(w=>w.length<=2);
    const showOne=i=>{
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      active.replaceChildren(mistake(missed[i],words.length===1));
    };
    active.setAttribute('aria-live','polite');
    if(words.length>1){
      const switches=el('div',undefined,'word-switch');
      if(simple){
        words.forEach((word,i)=>{
          const b=button('',()=>showOne(i),'word-toggle');
          b.append(el('b',word));tabs.push(b);switches.append(b);
        });
      }else{
        const select=el('select',undefined,'choose-word');
        select.setAttribute('aria-label','选择本轮错题');
        words.forEach((word,i)=>{
          const q=missed[i],part=q.parts[q.form==='groups'?q.answer*2:0];
          const excerpt=(part.display||part.text).slice(0,20);
          select.add(new Option((i+1)+'　'+word+' · '+excerpt,i));
        });
        select.onchange=()=>showOne(select.selectedIndex);
        switches.append(select);
      }
      list.append(switches);
    }
    showOne(0);list.append(active);body.append(list);
    row.append(button('重练错题',()=>launch(missed,true)));
  }else if(!r.review){
    row.append(button('再练一轮',()=>{
      state.settings.mode='mixed';state.settings.kind='混合';
      launch(practiceBatch(state.settings,store.data.practiceScope==='cumulative',
        r.queue.map(x=>x.id)));
    }));
  }else if(reviewPicks().length){
    row.append(button('继续重练',()=>launch(reviewPicks(),true)));
  }
  const standalone=view==='review'&&r.review;
  row.append(button(standalone?'返回学习首页':'返回练习设置',standalone?home:settings,row.childElementCount?'light':'solid'));
  const links=el('div',undefined,'result-links');
  links.append(button('学习记录',historyPage,'link'));
  if(window.czSlot.active)links.append(button('我的成绩',()=>location.assign('./rank.html'),'link'));
  if(!memory&&!store.issue)entry(links,{kind:r.review?'review':'practice',standalone,
    created:store.data.profile.createdAt,rev:store.data.revision,ids:r.queue.filter((q,i)=>r.answers?.[i]!==-1).map(q=>q.id),pending:!!pending},clear?null:row.firstChild);
  actions.append(row,links);
  body.append(actions);sheet.append(art,body);report.append(sheet);show(report);
}

let initializing=false;
async function init() {
  if(initializing)return;
  initializing=true;
  stage.setAttribute('aria-busy','true');
  stage.replaceChildren(el('div','正在读取练习题目…','notice'));
  // Keep a recovery action available after the entry script has booted.
  const waiting=stage.firstChild;
  const slow=setTimeout(()=>{
    if(!waiting.isConnected)return;
    const retry=button('重新加载',()=>{
      const url=new URL(location.href);
      url.searchParams.set('refresh',Date.now());
      location.replace(url.href);
    },'outline');
    waiting.replaceChildren(el('p','练习加载较慢。'),retry);
  },6500);
  const start=performance.now();
  let phase='materials';
  try {
    if(daily){
      try{
        const local=JSON.parse(localStorage.getItem(key)),date=localDay();
        if(!local?.dailyTasks?.[date]&&local?.today?.date!==date)warmRecommendations();
      }catch{/* Private browsing can use on-demand selection. */}
    }
    ({bank,books} = await loadBank(view==='final'));
    phase='profile';
    store = new GrowthStore(bank);
    await loadRecord();
  } catch(error) {
    loadFailure('quiz_load_error',error,phase,start);
    const box = el('div', undefined, 'notice');
    box.setAttribute('role','alert');
    box.append(el('p',phase==='materials'?'练习资料加载失败，请重试。':'练习打开失败，请重试。'), button('重新加载',view==='final'&&phase==='profile'?()=>location.reload():init,'outline'));
    show(box);
  } finally {
    clearTimeout(slow);
    initializing=false;
    stage.removeAttribute('aria-busy');
  }
}
function sync() {
  if (initializing || view === 'final' || !store?.data || busy || document.hidden) return;
  if (store.changed() || (daily && day !== localDay())) loadRecord('已读取最新学习进度。');
}
export async function temporaryPractice(mode,session,loaded,volumes,back) {
  stage=$('#stage');
  finals = undefined;
  view = mode;
  daily = view === 'daily';
  home = back;
  store = session;
  bank = loaded;
  books = volumes;
  await loadRecord();
}
export async function embeddedDaily(session,loaded,volumes,panel) {
  view='daily';daily=true;store=session;bank=loaded;books=volumes;stage=panel;
  $('.bar .return')?.addEventListener('click',()=>recordExit('home'));
  listen();
  initializing=true;
  try{await loadRecord()}finally{initializing=false}
}
function listen(){
  window.addEventListener('storage',e => { if (!e.key || e.key === key) sync(); });
  window.addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',sync);
  setInterval(sync,30000);
}
if (!embedded) window.czSlot.study(()=>{
  window.czBooted?.();
  if(view!=='final'&&freshReader())return location.replace('./');
  listen();
  init();
});

// Show the grade immediately. A note can finish in the background but may
// only render in the same, still attached card, never over a later question.
function fillNotes(q,host,render,request=bank.explain?.(q)){
  if(!request)return render();
  const status=el('span',undefined,'usage-reason');
  host.append(status);
  const timer=setTimeout(()=>{if(status.isConnected)status.textContent='正在加载解析…'},800);
  request.then(()=>{
    clearTimeout(timer);
    if(status.isConnected){status.remove();render()}
  },()=>{
    clearTimeout(timer);
    if(!status.isConnected)return;
    status.replaceChildren(button('重新加载解析',()=>{status.remove();fillNotes(q,host,render)},'link'));
  });
}
function presentPractice(q,order,chosen,choices,respond){
  const pair=!q.extra && q.parts.length===2;
  const answered=chosen!==undefined;
  const virtual = q.w.kind === '虚词';
  $('.tag').textContent = q.w.kind;
  $('.tag').classList.toggle('virtual', virtual);
  const term = '“' + q.w.term + '”';
  if(q.extra)extraPrompt(q);
  else if (q.form) {
    $('.paper').dataset.form = q.form;
    trainingPrompt(q);
  } else if (q.prompt) {
    $('#prompt').textContent = q.prompt;
  } else if (pair) {
    $('#prompt').textContent = virtual
      ? '两处虚词' + term + '在句中的意义是否相同？'
      : '两处' + term + '的意思相同吗？';
  } else {
    $('#prompt').textContent = term + '在句中应理解为？';
  }
  if (!q.form && !q.extra) q.parts.forEach((part, j) => $('#quotes').append(renderQuote(part, j, pair)));
  if (pair) choices.className = 'pair';
  else if (q.examUsageKey) choices.className = q.options.length === 2 ? 'binary' : 'usage-list';
  if(q.extra?.kind==='short'){
    if(!answered)shortField(q,choices,respond);
  }else order.forEach((v, j) => {
    const b = button('', () => respond(v), 'option');
    b.dataset.value = v;
    const content=q.form?trainingOption(q,v):el('span');
    if(!q.form)content.append(q.extra?marked(option(q,v)):option(q,v));
    b.append(el('span', String.fromCharCode(65 + j)),content);
    if (answered) {
      b.disabled = true;
      if (v === q.answer || v === chosen) {
        b.classList.add(v === q.answer ? 'right' : 'wrong');
        b.append(el('small',v===q.answer?'正确答案':'你的选择','answer-state'));
      }
    }
    choices.append(b);
  });
  if(!answered){bank.explain?.(q)?.catch(()=>{});return}
  if(q.extra)return extraFeedback(q,chosen,order);
  const host=$('#feedback');
  const pending=bank.explain?.(q);
  if(pending){
    verdict(chosen===q.answer,q.form?'ABCD'[order.indexOf(q.answer)]:option(q,q.answer));
  }
  fillNotes(q,host,()=>{
    if($('#feedback')!==host)return;
    host.replaceChildren();
    if(q.form)explainTraining(q,chosen,order);
    else feedback(q,chosen);
  },pending);
}

// Reading uses the same IDs as voluntary practice. Only its queue is
// separate, so a ten-item check never replaces a paused voluntary round.
let readerLoad;
const tabRounds=new Map();
let writingLesson=Promise.resolve();
function validLessonRound(r,pool){
  if(!r||r.review!==false||!Array.isArray(r.answers)||!Array.isArray(r.queue)||
     r.queue.length!==10||!Number.isInteger(r.index)||r.index<0||r.index>10||
     r.answers.length<r.index||r.answers.length>Math.min(r.index+1,10))return false;
  const ids=new Set();
  return r.queue.every((row,i)=>{
    const q=pool.find(q=>q.id===row?.id);
    if(!q||ids.has(q.id)||!Array.isArray(row.order))return false;
    ids.add(q.id);
    return row.order.length===q.options.length&&new Set(row.order).size===row.order.length&&
      row.order.every(v=>q.options.includes(v))&&
      (i>=r.answers.length||q.options.includes(r.answers[i])||
       r.answers[i]===-1&&q.extra?.kind==='short');
  });
}
// Resolve the highlighted occurrence, not just another use of the same word.
export function readingAnchor(lesson,work,q){
  const candidates=[];
  if(q.extra){
    const x=q.extra;
    const lines=x.quotes.filter(([src])=>src===work).map(([,s])=>s);
    if(x.kind==='error'||!x.quotes.length)lines.push(x.choices[q.answer]);
    for(const line of lines){
      for(const m of line.matchAll(/\[([^\]]+)\]/g)){
        const left=line.slice(0,m.index).replace(/[\[\]]/g,'');
        candidates.push({line:line.replace(/[\[\]]/g,'').split(/\s/)[0],at:left.length,term:m[1]});
      }
    }
  }else for(const part of q.parts){
    if(part.work!==work)continue;
    const line=part.display||part.text;
    for(const [a,b] of part.spans)candidates.push({line,at:a,term:line.slice(a,b)});
  }
  const clean=text=>text.replace(/[^\u3400-\u9fff]/g,'');
  for(const {line,at,term} of candidates){
    const left=clean(line.slice(0,at)).slice(-7),right=clean(line.slice(at+term.length)).slice(0,7);
    const positions=new Map();
    for(const s of lesson.spans||[]){
      const offset=s.a+lesson.text.slice(s.a,s.b).indexOf(term);
      if(offset<s.a)continue;
      if(!clean(lesson.text.slice(Math.max(0,offset-26),offset)).endsWith(left)||
         !clean(lesson.text.slice(offset+term.length,offset+term.length+26)).startsWith(right))continue;
      if(!positions.has(offset)||s.term===term)positions.set(offset,s.a+'-'+s.b);
    }
    if(positions.size===1)return positions.values().next().value;
    // Terms introduced in the common bank may not have a dictionary card.
    // Match the exact local quotation before highlighting plain text.
    const start=lesson.text.indexOf(line);
    if(start>=0&&lesson.text.indexOf(line,start+1)<0&&lesson.text.slice(start+at,start+at+term.length)===term){
      return {a:start+at,b:start+at+term.length};
    }
  }
}
function compactLessonResult(q) {
  const key=practiceItem(q).word;
  if(q.form==='match')return key+' · '+q.parts[0].semantic;
  if(q.extra&&['error','usage','poly','infer'].includes(q.extra.kind)){
    return q.w.term+' · '+q.extra.why.split(/[。！？]/)[0];
  }
  if(!q.extra&&q.parts.length===2)return key+' · '+q.parts.map(p=>p.semantic).join('／');
  const text=q.extra?.reference||q.choiceLabels[q.answer];
  return key+' · '+String(text).replace(/[\[\]]/g,'');
}
function freshReader(){
  try{
    return !window.czSlot.active && !window.czSlot.unfinished &&
      sessionStorage.getItem(key+'.temporary')===null &&
      [key,key+'.backup',window.czSlot.space+'quiz.v3',window.czSlot.space+'quiz.v3.backup'].every(k=>localStorage.getItem(k)===null);
  }catch{return false}
}
async function readerData(lesson){
  if(freshReader()){
    try{
      const data=await studyData(lessonName(lesson.title));
      if(freshReader())return {bank:{works:data.works,version:data.version,contentVersion:data.content,
        all:new Map(data.questions.map(q=>[q.id,q])),isolated:[],skippedPairs:0},single:true};
    }catch{/* A full cached bank may still be available. */}
  }
  readerLoad ||=loadBank().catch(error=>{readerLoad=null;throw error});
  return readerLoad;
}
export function warmLesson(lesson){return readerData(lesson)}
export async function openLessonRound({lesson,body,dialog,active,hint,locate,close,restart,again,resumed,showError}){
  const data=await readerData(lesson);
  await writingLesson.catch(()=>{});
  if(!active())return;
  if(data.single&&!freshReader())throw Error('stale');
  bank=data.bank;
  const work=bank.works.findIndex(w=>w.title===lesson.title&&grade(w.book)===lesson.book);
  if(work<0)throw Error('lesson mapping');
  const f={book:bank.works[work].book,work:String(work)},k=practiceKey(f,false);
  const pool=practiceCandidates(bank,f);
  const slot=window.czSlot, tabKey=slot.space+'reader10.'+bank.version+'.'+work;
  const session=new GrowthStore(bank);
  await session.open();
  if(!active())return;
  if(!slot.current()||session.issue){
    showError(session.issue||'账号已切换，请重新加载。',()=>location.reload());
    return;
  }
  // Browsing a text must not set a grade or start a daily task for a visitor.
  const saved=!!session.data?.profile;
  const readTab=()=>{try{return JSON.parse(sessionStorage.getItem(tabKey))}catch{return null}};
  const prior=saved?session.data.lessonRounds?.[k]:tabRounds.get(tabKey)||readTab();
  const old=validLessonRound(prior,pool)?prior:null;
  const progress=session.data?.questionProgress||{};
  let r=old,locked=false;
  const checks=()=>active()&&slot.current();
  const writable=()=>{if(!slot.current()||session.changed())throw Error('stale')};
  async function persist(round,updated){
    writable();
    if(saved){
      const g=updated||structuredClone(session.data);
      g.lessonRounds={...g.lessonRounds,[k]:round};
      if(!updated&&round.index===0&&round.answers.length===0)
        g.practiceLast={...g.practiceLast,[k]:round.queue.map(x=>x.id)};
      await session.save(g);
    }else{
      tabRounds.set(tabKey,round);
      try{sessionStorage.setItem(tabKey,JSON.stringify(round))}catch{}
    }
    r=round;
    hint(r.index===10?0:r.index+1);
  }
  const storageFailure=()=>showError('进度已变化或未能保存，请重新读取练习。',()=>location.reload());
  async function commit(fn){
    if(locked||!checks())return;
    locked=true;
    try{
      writingLesson=fn();
      await writingLesson;
      if(checks())render();
    }catch{storageFailure()}
    finally{locked=false}
  }
  if(restart||!old||(old.index===10&&!resumed)){
    const previous=(saved&&session.data.practiceLast?.[k])||old?.queue.map(x=>x.id)||[];
    const picks=mixedDraw(pool,10,{single:true,lesson:lessonLevel(old,bank),progress,
      previous:Array.isArray(previous)?previous:[]});
    if(picks.length!==10)throw Error('incomplete lesson');
    const s=fresh(bank.version);
    begin(s,picks);
    await commit(async()=>{
      await persist(s.round);
      window.czStudy?.('lesson_start');
    });
  }else render();

  function render(){
    const {queue,index:i,answers}=r;
    const done=i===queue.length, graded=answers.length>i;
    hint(done?0:i+1);
    body.replaceChildren();
    body.classList.toggle('just-graded',graded);
    const counter=$('#drill-count');
    counter.textContent=done?'':(i+1)+' / '+queue.length;
    const actions=el('div',undefined,'drill-actions');
    const pin=(where,q)=>{
      if(!lesson.spans)return;
      const at=readingAnchor(lesson,work,q);
      if(at)where.append(button('回原句',()=>{if(!locked)locate(at)},'drill-link'));
    };
    if(done){
      const all=queue.every(({id},j)=>bank.all.get(id).answer===answers[j]);
      const art=el('div',undefined,'lesson-finish');
      art.append(el('h3',all?'本篇全对':'本篇练习完成'),el('span',all?'一气呵成':'温故知新','lesson-seal'));
      body.append(art);
      queue.forEach(({id},j)=>{
        const q=bank.all.get(id),ok=q.answer===answers[j],pending=answers[j]===-1;
        const row=el('div',undefined,'drill-row');
        row.append(el('small',pending?'未判定':ok?'正确':'错误',ok?'':'missed'),
          el('span',compactLessonResult(q)));
        pin(row,q);
        body.append(row);
      });
      actions.append(button('再练一轮',again,'drill-link'),button('返回课文',close,'try-lesson'));
      if(slot.active)actions.append(button('我的成绩',()=>location.assign('./rank.html'),'drill-link'));
      body.append(actions);
    }else{
      const {id,order}=queue[i],q=bank.all.get(id);
      const paper=el('div',undefined,'paper'),tag=el('span',undefined,'tag');
      const prompt=el('h3'),quotes=el('div'),choices=el('div'),notes=el('div');
      prompt.id='prompt';quotes.id='quotes';choices.id='choices';notes.id='feedback';
      tag.hidden=notes.hidden=true;notes.setAttribute('role','status');
      paper.append(tag,prompt,quotes,choices,notes);
      body.append(paper);
      const respond=value=>commit(async()=>{
        if(!choices.isConnected||graded||r.index!==i||r.answers.length!==i)return;
        writable();
        for(const control of choices.querySelectorAll('button,input'))control.disabled=true;
        const g=saved?structuredClone(session.data):null;
        const quiz=g?.practice||fresh(bank.version), paused=quiz.round;
        const nextRound=structuredClone(r);
        quiz.round=nextRound;
        answer(quiz,q,value);
        quiz.round=paused;
        if(g&&value!==-1)await recordAttempt(g,id,value===q.answer,new Date(),bank);
        await persist(nextRound,g);
        if(!session.temporary&&value!==-1)window.czScore?.bank(q,value,'practice');
        if(i===0)window.czStudy?.('lesson_first');
        if(i+1===queue.length)window.czStudy?.('lesson_complete');
      });
      presentPractice(q,order,answers[i],choices,respond);
      for(const src of quotes.querySelectorAll('.source')){
        const origin=src.firstChild;
        if(origin?.nodeType===Node.TEXT_NODE&&[title(lesson.title),title(lesson.title)+' · '+f.book].includes(origin.textContent)){
          origin.remove();
          if(!src.childNodes.length)src.hidden=true;
        }
      }
      choices.classList.add('drill-options');
      notes.classList.add('drill-feedback');
      if(graded){
        pin(actions,q);
        actions.append(button(i+1===queue.length?'查看结果':'下一题',()=>commit(async()=>{
          if(choices.isConnected&&r.index===i)await persist({...r,index:i+1});
        }),'try-lesson'));
        body.append(actions);
      }
    }
    body.focus({preventScroll:true});
    dialog.scrollTop=0;
    if(graded&&actions.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom-8){
      const feedback=$('#feedback');
      dialog.scrollTop=Math.min(dialog.scrollHeight-dialog.clientHeight,
        feedback.getBoundingClientRect().top-dialog.getBoundingClientRect().top-64);
    }
  }
}
