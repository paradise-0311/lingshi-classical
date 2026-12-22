import {dailyMix} from './mix.js?v=873e4b89bd79';
import {begin, check, draw, attachPractice, makeBank, originalLines, validateSavedLines, modes, shuffle, fresh, restore} from './quiz-core.js?v=f91f5f651ca6';
import {fetchMaterial} from './material-request.js?v=b36f96e28809';
import {studyData,unpack,within} from './study-data.js?v=b7695c2d0783';

import {sources} from './study-hashes.js?v=ddf76c0c4041';
export const scopes = {current_volume: '当前册次学习', cumulative: '跨册综合复习'};
export const targets = [5, 10, 15];
export const volumeName = code => code[0] + '年级' + code[1] + '册';
export function catalogue(works) {
  const sequence = [];
  for (const {book} of works) {
    check(/^[七八九][上下]$/.test(book));
    if (sequence.at(-1) !== book) {
      check(!sequence.includes(book));
      sequence.push(book);
    }
  }
  return sequence.map(code => ({code, grade: code[0] + '年级', volume: volumeName(code)}));
}
export function allowedBooks(books, profile) {
  const i = books.findIndex(b => b.volume === profile.volume && b.grade === profile.grade);
  check(i >= 0 && Object.hasOwn(scopes, profile.learningScope));
  return books.slice(profile.learningScope === 'current_volume' ? i : 0, i + 1).map(b => b.code);
}

export const eligible = (bank, q, allowed) => !!q && !q.extra && bank.all.get(q.id) === q &&
  (q.form ? allowed.includes(q.focus) && (!q.reviewOnly || allowed.length > 1) :
    q.parts.every(p => allowed.includes(bank.works[p.work].book) && p.semantic && p.w.labels[p.sense]) &&
    originalLines(q).size === q.parts.length);
export const learned = (bank, profile) => allowedBooks(catalogue(bank.works), {...profile, learningScope:'cumulative'});
export function reviewable(bank, record, profile) {
  const range = learned(bank, profile);
  return record.wrong.map(id => bank.all.get(id)).filter(q => q && (!q.form || range.includes(q.focus)));
}

// Only verified bytes may reach the bank. Keep navigation aborts out of the
// failure count, including WebKit's early rejection before pagehide.
let leaving = false;
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide',()=>{leaving=true});
  window.addEventListener('pageshow',()=>{leaving=false});
}
function loadStep(){
  if(location.pathname.endsWith('quiz.html'))return 'quiz';
  return window.czEntry?.step || (document.getElementById('profile')?.hidden===false?'setup':'home');
}
export function loadFailure(action,error,stage,start) {
  const info={stage,elapsed:performance.now()-start,...error?.material,step:loadStep()};
  const report = () => {
    if (!leaving) window.czStudy?.(action,info);
  };
  if (error?.material?.reason==='network') setTimeout(report,180);
  else report();
}
// Promise.all can reject while other files are still downloading. A manual
// retry joins those transfers and reuses verified siblings, even without IDB.
const pendingMaterials=new Map();
function read(name) {
  if(!pendingMaterials.has(name)){
    const pending=readVerified(name).catch(error=>{
      pendingMaterials.delete(name);
      throw error;
    });
    pendingMaterials.set(name,pending);
  }
  return pendingMaterials.get(name);
}
async function readVerified(name,hash=sources[name]) {
  check(typeof hash==='string');
  const start = performance.now(), warm = globalThis.homeMaterials?.get(name);
  globalThis.homeMaterials?.delete(name);
  const file=name.startsWith('details/')?'detail':name;
  const stage=file==='lesson-order'||file==='detail'?'catalog':'materials';
  for (let attempt=1;attempt<=2;attempt++) {
    let reason='network',diagnosis={phase:'cache'};
    try {
      const path='data/'+name+'.json';
      let bytes,local=false;
      if(!warm && attempt===1 && typeof window!=='undefined' && globalThis.czResources){
        bytes=await globalThis.czResources.read(path,hash);
        local=!!bytes;
      }
      if(!bytes){
        const result=await within(warm && attempt===1?warm:fetchMaterial(name,attempt===2),
          ['quiz','training','index','textbook-index','practice-121'].includes(name)?(attempt===1?31000:21000):10000);
        if (!result.bytes) {
          reason=result.reason;
          diagnosis={phase:result.phase,gap:result.gap,deadline:result.deadline};
          throw Error('读取未完成');
        }
        bytes=result.bytes; local=!!result.local;
      }
      diagnosis={phase:'verify'};
      reason='crypto';
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      reason='integrity';
      check([...digest].map(n=>n.toString(16).padStart(2,'0')).join('')===hash);
      reason='parse';
      const data=JSON.parse(new TextDecoder().decode(bytes));
      if(!local && !name.startsWith('details/'))await globalThis.czResources?.remember(path,hash,bytes);
      if(attempt===2) window.czStudy?.('material_recovered',{file,stage,attempt,step:loadStep(),elapsed:performance.now()-start});
      return data;
    } catch (err) {
      const material={file,stage,reason,attempt,...diagnosis};
      if(attempt===2 || reason==='crypto' || reason==='parse' || leaving) {
        const failure=new Error('学习资料暂时无法读取，请重新加载。');
        failure.material=material;
        throw failure;
      }
      await pause(240);
      if(leaving) throw err;
      window.czStudy?.('material_retry',{...material,step:loadStep(),elapsed:performance.now()-start});
    }
  }
}
export async function checkedData(name,details){
  if(!name.startsWith('details/'))return read(name);
  const file='./quiz-integrity.js?v=140';
  const hashes=details||(await within(import(file),10000)).hashes;
  return readVerified(name,hashes[name]);
}
// The lesson directory, word lookup, notes and recommendation model are not
// required for grading. Older clients and migration still have the six sources.
export async function loadBank(complete=false) {
  if(!complete && typeof window!=='undefined' && window.location){
    try{
      const bank=unpack(await studyData('core'));
      check(bank.all.size===2924 && bank.contentVersion && bank.version);
      return {bank,books:catalogue(bank.works)};
    }catch(error){
      if(leaving)throw error;
      // Old data may already be in the verified cache during a rolling deploy.
      window.czStudy?.('runtime_retry',{stage:'runtime',reason:'fallback',attempt:2});
    }
  }
  const names=['manifest','quiz','index','textbook-index','training','practice-121'];
  const [manifest, data, index, texts, training, extra] = await Promise.all(names.map(read));
  check(manifest.schema === 2 && manifest.version === data.version &&
    manifest.lessonOrder === 'lesson-order.json');
  const bank = makeBank(data, index, texts, training);
  attachPractice(bank,extra);
  for(const name of names)pendingMaterials.delete(name);
  bank.contentVersion=manifest.version;return {bank, index, texts, books: catalogue(texts.works)};
}

export const localDay = (date = new Date()) => [date.getFullYear(), date.getMonth()+1, date.getDate()]
  .map(n => String(n).padStart(2,'0')).join('-');
const shift = (date, delta) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta, 12);
export function calendar(records, date = new Date()) {
  const day = localDay(date);
  const days = Object.keys(records).filter(d => d <= day && records[d].valid).sort();
  let last, streak = 0, longest = 0;
  for (const d of days) {
    streak = last && localDay(shift(last, 1)) === d ? streak + 1 : 1;
    last = new Date(d + 'T12:00:00');
    longest = Math.max(longest, streak);
  }
  if (!records[day]?.valid && !records[localDay(shift(date,-1))]?.valid) streak = 0;
  const week = Array.from({length: 7}, (_, i) => localDay(shift(date, i - (date.getDay()+6)%7)));
  return {week, weekCount: week.filter(d => d <= day && records[d]?.valid).length,
    longest, streak, total: days.length};
}

function distribution(list) {
  const count = {single: 0, meaning: 0, usage: 0};
  for (const q of list) count[q.mode]++;
  return count;
}

// Select scarce cross-text pairs first. Reserve room for mistakes in the
// other modes, then use unseen items, then previously practised items.
export function selectQuestions(pool, target, wrong, progress, random = Math.random) {
  const unit = target / 5, quota = {single: 3*unit, meaning: unit, usage: unit};
  const priority = q => wrong.has(q.id) ? 0 : Object.hasOwn(progress, q.id) ? 2 : 1;
  const byPriority = [[],[],[]];
  for (const q of pool) byPriority[priority(q)].push(q);
  const maxMistakes = Math.min(3, Object.entries(distribution(byPriority[0]))
    .reduce((n,[mode,k]) => n + Math.min(k,quota[mode]),0));
  let best = [], bestScore = -1;
  for (let pass = 0; pass < 8; pass++) {
    const groups = byPriority.map(items => shuffle(items, random));
    const taken = new Set(), lines = new Set(), picked = [], counts = distribution([]);
    let mistakes = 0, unseen = 0;
    const fits = q => !(wrong.has(q.id) && mistakes >= 3) && !taken.has(q.id) &&
      q.parts.every(p => !lines.has(p.text));
    function add(q) {
      taken.add(q.id);
      q.parts.forEach(p => lines.add(p.text));
      picked.push(q);
      counts[q.mode]++;
      if (wrong.has(q.id)) mistakes++;
      else if (priority(q) === 1) unseen++;
    }
    function take(group, mode) {
      if (mode === 'usage') {
        for (const form of shuffle(['match','odd','groups'],random)) {
          if (counts.usage >= quota.usage) return;
          if (picked.some(q => q.form === form)) continue;
          const q = group.find(q => q.form === form && fits(q));
          if (q) add(q);
        }
      }
      for (const q of group) {
        if (picked.length === target || (mode && counts[mode] === quota[mode])) break;
        if ((!mode || mode === q.mode) && fits(q)) add(q);
      }
    }
    // In a small book a single unlucky comparison can exhaust both
    // endpoints needed by two others. Search the scarce quota exactly.
    if (pass === 2) {
      const pairs = groups.flatMap(xs => xs.filter(q => q.mode === 'meaning'));
      const match = (start, used, errors, remaining) => {
        if (!remaining) return [];
        for (let i = start; i <= pairs.length - remaining; i++) {
          const q = pairs[i], penalty = Number(wrong.has(q.id));
          if (errors + penalty > 3 || q.parts.some(p => used.has(p.text))) continue;
          const next = new Set(used);
          q.parts.forEach(p => next.add(p.text));
          const tail = match(i+1, next, errors+penalty, remaining-1);
          if (tail) return [q,...tail];
        }
      };
      if (pairs.length <= 64) (match(0,new Set(),0,quota.meaning) || []).forEach(add);
    }
    if (pass === 0 || pass % 2 === 1) {
      for (const q of groups[0]) {
        if (mistakes === 3) break;
        if (counts[q.mode] < quota[q.mode] && fits(q)) add(q);
      }
    }
    for (const mode of ['meaning','usage','single']) {
      for (const group of groups) take(group, mode);
    }
    const balanced = picked.length === target;
    if (!balanced) for (const group of groups) take(group);
    const score = picked.length * 10000 + Number(balanced) * 1000 + mistakes * 20 + unseen;
    if (score > bestScore) { best = picked; bestScore = score; }
    if (balanced && mistakes === maxMistakes) break;
    if (!pool.length) break;
  }
  // A greedy pair can occupy two otherwise usable sentences. Reuse the
  // core's maximum matching fallback, still capped at three old mistakes.
  if (best.length < target) {
    const fallback = draw([...byPriority[1], ...byPriority[2], ...draw(byPriority[0], 3, random)], target, random);
    if (fallback.length > best.length) best = fallback;
  }
  return shuffle(best, random);
}

export function ensureTask(g, bank, quiz, now = new Date(), random = Math.random) {
  const date = localDay(now);
  if (g.dailyTasks[date]) return g.dailyTasks[date];
  const {grade, volume, dailyTarget, learningScope} = g.profile;
  const books = allowedBooks(catalogue(bank.works), g.profile);
  const pool = [...bank.all.values()].filter(q => !q.transfer && eligible(bank,q,books));
  const initial = selectQuestions(pool, dailyTarget, new Set(quiz.wrong), g.questionProgress, random);
  const selected = dailyMix(g,bank,date,initial,pool,random,{books,locked:new Set(quiz.wrong)});
  const session = fresh(bank.version);
  if (selected.length) begin(session, selected, false, random);
  const target = selected.length;
  const task = {mixVersion:1,date, grade, volume, learningScope, books, dailyTarget, target,
    questionIds: selected.map(q => q.id), distribution: distribution(selected),
    orders: session.round?.queue.map(item => item.order) || [],
    completedIds: [], correctCount: 0, createdAt: +now, startedAt: null, completedAt: null,
    status: target ? 'ready' : 'empty'};
  g.dailyTasks[date] = task;
  g.dailyRecords[date] = {date, count: 0, target, valid: false, completedAt: null};
  return task;
}

export function recordAttempt(g, id, correct, now = new Date()) {
  const p = g.questionProgress[id] ??= {attempts: 0, correctCount: 0, wrongCount: 0, recentAttempts: []};
  p.attempts++;
  p[correct ? 'correctCount' : 'wrongCount']++;
  p.lastAttemptAt = +now;
  p.lastResult = correct;
  p.recentAttempts.push({at: +now, correct});
  if (p.recentAttempts.length > 5) p.recentAttempts.shift();
  const date = localDay(now), t = g.dailyTasks[date];
  if (!t || !t.questionIds.includes(id) || t.completedIds.includes(id)) return;
  t.completedIds.push(id);
  if (correct) t.correctCount++;
  t.startedAt ??= +now;
  const r = g.dailyRecords[date];
  r.count = t.completedIds.length + (t.archivedCount || 0);
  r.valid = r.count === t.target && t.target > 0;
  t.status = r.valid ? 'completed' : 'started';
  if (r.valid) r.completedAt = t.completedAt = +now;
}

export function initial(quiz) {
  return {schema: 1, version: 'growth-v1', revision: 0, profile: null,
    dailyTasks: {}, dailyRecords: {}, questionProgress: {}, practice: quiz};
}

const natural = n => Number.isSafeInteger(n) && n >= 0;
const object = v => v && typeof v === 'object' && !Array.isArray(v);
export function validate(g, bank) {
  check(g.schema === 1 && g.version === 'growth-v1' && natural(g.revision));
  check(g.practiceScope === undefined || ['profile','custom','cumulative'].includes(g.practiceScope));
  const books = catalogue(bank.works);
  allowedBooks(books,g.profile);
  check(targets.includes(g.profile.dailyTarget) && natural(g.profile.createdAt) && natural(g.profile.updatedAt));
  check(object(g.dailyRecords) && object(g.dailyTasks) && object(g.questionProgress));
  check(Object.keys(g.dailyRecords).length === Object.keys(g.dailyTasks).length);
  for (const [date,t] of Object.entries(g.dailyTasks)) {
    const r = g.dailyRecords[date], allowed = allowedBooks(books,t);
    check(/^\d{4}-\d\d-\d\d$/.test(date) && localDay(new Date(date+'T12:00:00')) === date &&
      date === t.date && r.date === date && JSON.stringify(t.books) === JSON.stringify(allowed));
    check(targets.includes(t.dailyTarget) && natural(t.target) && t.target <= t.dailyTarget &&
      Array.isArray(t.questionIds) && Array.isArray(t.orders) && Array.isArray(t.completedIds) &&
      t.questionIds.length + (t.archivedCount || 0) + (t.archivedPending || 0) === t.target && t.orders.length === t.questionIds.length && r.target === t.target &&
      r.count === t.completedIds.length + (t.archivedCount || 0) && new Set(t.completedIds).size === t.completedIds.length &&
      t.completedIds.every(id => t.questionIds.includes(id)) && natural(t.correctCount) && t.correctCount <= r.count);
    check(r.valid === (t.target > 0 && r.count === t.target) && r.completedAt === t.completedAt &&
      natural(t.createdAt) && (r.valid ? natural(t.completedAt) : t.completedAt === null) &&
      (t.startedAt === null ? !r.count : natural(t.startedAt)) &&
      t.status === (!t.target ? 'empty' : r.valid ? 'completed' : t.startedAt !== null ? 'started' : 'ready'));
    for (const k of ['archivedCount','archivedPending']) {
      if (t[k] !== undefined) check(natural(t[k]) && g.migration?.history?.[date]?.[k] === t[k]);
    }
    const questions = t.questionIds.map((id,i) => {
      const q = bank.all.get(id), order = t.orders[i];
      check(eligible(bank,q,allowed) && Array.isArray(order) && new Set(order).size === q.options.length &&
        order.length === q.options.length && order.every(o => q.options.includes(o)));
      return q;
    });
    validateSavedLines(questions);
    const dist = distribution(questions);
    check(Object.keys(modes).every(m => t.distribution[m] === dist[m]));
  }
  function validateProgress(p) {
    check(natural(p.attempts) && p.attempts > 0 && natural(p.correctCount) &&
      natural(p.wrongCount) && p.attempts === p.correctCount + p.wrongCount &&
      Array.isArray(p.recentAttempts) && p.recentAttempts.length === Math.min(p.attempts,5) &&
      p.recentAttempts.every(a => natural(a.at) && typeof a.correct === 'boolean') &&
      p.lastResult === p.recentAttempts.at(-1).correct && p.lastAttemptAt === p.recentAttempts.at(-1).at);
  }
  for (const [id,p] of Object.entries(g.migration?.retiredProgress || {})) {
    check(!bank.all.has(id) && /^(s[a-f0-9]{20}|p[a-f0-9]{40})$/.test(id));
    validateProgress(p);
  }
  for (const [id,p] of Object.entries(g.questionProgress)) {
    check(bank.all.has(id));
    validateProgress(p);
  }
  const s = g.practice;
  check(s.version === bank.version);
  restore(JSON.stringify({...s, round:null}),bank);
  if (s.round !== null) validateRound(s,g.questionProgress,bank);
  return g;
}

export function validateRound(record, progress, bank) {
  const snapshot = structuredClone(record), r = snapshot.round;
  if (r !== null) {
    check(Array.isArray(r.queue) && r.queue.length <= bank.all.size);
    for (const [i,{id}] of r.queue.entries()) {
      if (r.answers[i]===-1 || !Object.hasOwn(progress,id) || (i >= r.answers.length && !r.review)) continue;
      snapshot.wrong = snapshot.wrong.filter(v => v !== id);
      snapshot.mastered = snapshot.mastered.filter(v => v !== id);
      snapshot[i < r.answers.length && r.answers[i] === bank.all.get(id).answer ? 'mastered' : 'wrong'].push(id);
    }
  }
  restore(JSON.stringify(snapshot),bank);
}

