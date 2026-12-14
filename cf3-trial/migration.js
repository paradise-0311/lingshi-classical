const storageKey='lingshi.classical.cf3trial.quiz.v3';
import {check, restore, fresh, shuffle, originalLines} from './quiz-core.js?v=132';
import {allowedBooks, catalogue, eligible, initial, localDay, validate, validateRound} from './growth.js?v=132';
import {sameChoices} from './round-compat.js?v=132';

const supported = ['7dbc45d92dd11c7ca02e','07cbb773a72f86e477cd','a30de2fac167df484d0b','68f2f0ab489294b458b7','ac737674cd9c73c2fd5c'];
const idPattern = /^(s[a-f0-9]{20}|p[a-f0-9]{40}|v[a-f0-9]{24})$/;
const known = (version, bank) => version === bank.version || supported.includes(version);
const serial = JSON.stringify;
const natural = n => Number.isSafeInteger(n) && n >= 0;
export function unknownVersion(data, bank, growth = true) {
  if (!data || typeof data !== 'object') return false;
  if ('schema' in data && data.schema !== (growth ? 1 : 2)) return true;
  if (growth && 'version' in data && data.version !== 'growth-v1') return true;
  const record = growth ? data.practice : data;
  return !!record && typeof record === 'object' &&
    (('schema' in record && record.schema !== 2) || ('version' in record && !known(record.version, bank)));
}

// Validate the lifetime record separately. An obsolete queue must never cost
// the student unrelated totals or the current states of retained questions.
function practice(s, bank, progress) {
  check(known(s.version,bank) && Object.hasOwn(s,'round'));
  const ids = [...s.wrong,...s.mastered];
  check(Array.isArray(s.wrong) && Array.isArray(s.mastered) && ids.length <= s.answered &&
    ids.every(id => typeof id === 'string' && idPattern.test(id)) && new Set(ids).size === ids.length);
  const record = restore(serial({...s,round:null}),bank);
  if (s.round === null) return {record,restart:false};
  try {
    check(s.round.queue.every(({id}) => sameChoices(s.version,bank.all.get(id))));
    // Growth can legitimately have newer daily attempts for a paused round.
    // validate() reconstructs its paused membership, then calls official restore.
    record.round = s.round;
    if (progress) validateRound(record,progress,bank);
    else restore(serial(record),bank);
    return {record,restart:false};
  } catch {
    record.round = null;
    return {record,restart:true};
  }
}

function retired(s, bank, restart) {
  const gone = id => !bank.all.has(id);
  return {wrong:s.wrong.filter(gone),mastered:s.mastered.filter(gone),
    round:restart ? s.round : null};
}

export function importQuiz(bank,raw) {
  const s = JSON.parse(raw);
  const {record,restart} = practice(s,bank);
  const g = initial(record);
  g.practiceScope = 'custom';
  g.migration = {from:s.version,to:bank.version,source:storageKey,restart,at:Date.now(),retired:retired(s,bank,restart)};
  return g;
}
export function legacy(bank, storage) {
  const [raw,backup] = [storageKey,storageKey+'.backup'].map(k => storage.getItem(k));
  if (raw === null && backup === null) return {value:initial(fresh(bank.version))};
  if (raw !== null) {
    try {
      if (unknownVersion(JSON.parse(raw),bank,false)) return {unknown:true};
      return {value:importQuiz(bank,raw)};
    } catch { /* Offer explicit recovery from the independently validated copy. */ }
  }
  if (backup !== null) {
    try {
      if (unknownVersion(JSON.parse(backup),bank,false)) return {unknown:true};
      return {backup:importQuiz(bank,backup)};
    } catch { /* Keep both original strings. */ }
  }
  return {};
}

function repairTask(g, t, date, bank, source, today, random) {
  const books = allowedBooks(catalogue(bank.works), t);
  const record = g.dailyRecords[date];
  const done = t.archivedCount ?? 0, pendingBefore = t.archivedPending ?? 0;
  check(natural(done) && natural(pendingBefore) && Array.isArray(t.questionIds) &&
    Array.isArray(t.completedIds) && Array.isArray(t.orders) &&
    t.questionIds.length + done + pendingBefore === t.target && t.questionIds.length === t.orders.length &&
    t.target <= 15 && new Set(t.questionIds).size === t.questionIds.length &&
    t.completedIds.every(id=>t.questionIds.includes(id)) &&
    new Set(t.completedIds).size === t.completedIds.length && record.count === t.completedIds.length + done);
  const used = new Set(), slots = [], lost = [];
  const remaining = {...t.distribution};
  for (const mode of ['single','usage','meaning']) check(natural(remaining[mode]));
  for (const [index,id] of t.questionIds.entries()) {
    const q = bank.all.get(id), order = t.orders[index];
    check(typeof id === 'string' && idPattern.test(id) && Array.isArray(order));
    if (!sameChoices(source,q) || !eligible(bank,q,books) ||
        order.length !== q.options.length || !q.options.every(o => order.includes(o))) {
      lost.push({id,index,order,done:t.completedIds.includes(id)});
      continue;
    }
    check(--remaining[q.mode] >= 0);
    for (const line of originalLines(q)) {check(!used.has(line)); used.add(line);}
    slots[index] = {q,order};
  }
  if (!lost.length) return;
  const modes = ['single','usage','meaning'].flatMap(m => {
    check(remaining[m] <= t.target);
    return Array(remaining[m]).fill(m);
  });
  check(modes.length === lost.length);
  const pending = lost.filter(v=>!v.done);
  // A completed legacy question still occupies its original lines today.
  for (const {id,done} of lost) if (done) {
    for (const item of id.slice(1).match(/.{20}/g) || []) {
      const text = bank.legacyLines.get(item);
      if (text) used.add(text);
    }
  }
  const previous = g.migration.history[date];
  const history = g.migration.history[date] = {lost:[...(previous?.lost || []),...lost],
    archivedCount:done+lost.length-pending.length, archivedPending:pendingBefore+(date < today ? pending.length : 0),
    replaced:[...(previous?.replaced || [])]};
  const needed = date < today ? [] : pending;
  const pool = needed.length ? shuffle([...bank.all.values()].filter(q => eligible(bank,q,books)),random) : [];
  for (const item of lost) {
    const pos = modes.findIndex(m => (m === 'single') === item.id.startsWith('s'));
    check(pos >= 0);
    const [mode] = modes.splice(pos,1);
    if (!needed.includes(item)) continue;
    const fits = q => !t.questionIds.includes(q.id) && q.parts.every(p => !used.has(p.text));
    const q = pool.find(q=>q.mode===mode && q.form && fits(q)) ||
      pool.find(q=>q.mode===mode && fits(q)) || pool.find(q=>q.mode==='single' && fits(q)) || pool.find(fits);
    check(q);
    q.parts.forEach(p => used.add(p.text));
    slots[item.index] = {q,order:shuffle(q.options,random)};
    history.replaced.push({from:item.id,to:q.id});
  }
  t.archivedCount = history.archivedCount;
  t.archivedPending = history.archivedPending;
  const kept = slots.filter(Boolean);
  t.questionIds = kept.map(v=>v.q.id);
  t.orders = kept.map(v=>v.order);
  t.completedIds = t.completedIds.filter(id => t.questionIds.includes(id));
  t.distribution = {single:0,usage:0,meaning:0};
  kept.forEach(({q})=>t.distribution[q.mode]++);
}

// Called on a decoded copy only. A successful, guarded snapshot write commits
// the version, audit trail and all replacement orders in the same generation.
export function upgrade(g, bank, now = new Date(), random = Math.random) {
  check(!unknownVersion(g,bank));
  const source = g.practice.version;
  const {record,restart} = practice(g.practice,bank,g.questionProgress);
  const changed = source !== bank.version || restart;
  if (changed) {
    const archive = source !== bank.version ? retired(g.practice,bank,restart) : g.migration?.retired;
    g.practice = record;
    g.migration = {from:source,to:bank.version,source:'growth-v1',at:+now,restart,retired:archive,
      history:g.migration?.history || {},retiredProgress:g.migration?.retiredProgress || {}};
    if (source !== bank.version) {
      for (const [id,p] of Object.entries(g.questionProgress)) {
        if (bank.all.has(id)) continue;
        check(idPattern.test(id));
        g.migration.retiredProgress[id] = p;
        delete g.questionProgress[id];
      }
      for (const [date,t] of Object.entries(g.dailyTasks)) repairTask(g,t,date,bank,source,localDay(now),random);
    }
  }
  validate(g,bank);
  return {data:g,changed};
}
