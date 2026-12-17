import {localDay, eligible} from './growth.js?v=9422a5aef611';

// The selection model does not accept every pronoun exercise on 其. Only
// schedule unambiguous single-word questions in its cross-checked pool.
const single = q => q?.mode === 'single' && q.parts.length === 1 &&
  (q.w.kind === '实词' || (q.form === 'sense' && !q.prompt && q.w.term !== '其'));
const quote = q => q.parts[0];
const gloss = q => q.choiceLabels[q.answer];

export function adjacent(date, offset) {
  const day = new Date(date+'T12:00:00');
  day.setDate(day.getDate()+offset);
  return localDay(day);
}

// One entry per term. The source stays on the device. The new sentence must
// test exactly the same word, numbered sense, semantic value and answer.
function sameSense(a,b) {
  return single(a) && single(b) && a.w.id === b.w.id &&
    quote(a).sense === quote(b).sense && quote(a).semantic === quote(b).semantic &&
    gloss(a) === gloss(b) && quote(a).text !== quote(b).text;
}

function select(g,t,bank) {
  if (t.status !== 'completed' || !t.target) return [];
  const limit = t.target <= 5 ? 1 : 2;
  const questions = t.completedIds.map(id => bank.all.get(id)).filter(Boolean);
  const used = new Set(questions.flatMap(q => q.parts.map(p => p.text)));
  const missed = new Set(g.practice.wrong);
  const priority = q => Number(missed.has(q.id))*2 + Number(q.w.kind === '实词');
  const ranked = questions.filter(single).sort((a,b) => priority(b)-priority(a));
  const selected = [], terms = new Set();
  const pool = [...bank.all.values()].filter(q => single(q) && eligible(bank,q,t.books));
  for (const from of ranked) {
    if (terms.has(from.w.term)) continue;
    const options = pool.filter(q => sameSense(from,q) && !used.has(quote(q).text));
    options.sort((a,b) => (g.questionProgress[a.id]?.lastAttemptAt || 0) - (g.questionProgress[b.id]?.lastAttemptAt || 0));
    if (!options.length) continue;
    const to = options[0];
    selected.push({from:from.id,to:to.id});
    terms.add(from.w.term);
    used.add(quote(to).text);
    if (selected.length === limit) break;
  }
  const recap = ranked[0] || questions.find(q=>q.mode==='single');
  if (!selected.length && recap) selected.push({from:recap.id});
  return selected;
}

// Save only a small, optional hint when the goal is first met. Never rebuild
// yesterday's picks after a later retry, settings edit or reload.
export function remember(g,t,bank) {
  if (t.status === 'completed' && t.revisit === undefined) t.revisit = select(g,t,bank);
}

export function plan(g,t,bank) {
  if (!t || t.status !== 'completed') return [];
  const p = g.profile;
  const scheduled = t.recommendationVersion && !g.cf3Interrupted && t.volume === p.volume &&
    t.learningScope === p.learningScope && t.dailyTarget === p.dailyTarget;
  // Older completed tasks predate the preview. Leave them untouched.
  const hints = Array.isArray(t.revisit) ? t.revisit.slice(0,2) : [];
  const rows = [], terms = new Set();
  const used = new Set(t.questionIds.flatMap(id => bank.all.get(id)?.parts.map(part => part.text) || []));
  for (const hint of hints) {
    const from = bank.all.get(hint?.from), to = bank.all.get(hint?.to);
    if (from?.mode!=='single' || !t.completedIds.includes(from.id) || terms.has(from.w.term)) continue;
    terms.add(from.w.term);
    const canUse = scheduled && sameSense(from,to) && eligible(bank,to,t.books) && !used.has(quote(to).text);
    if (canUse) used.add(quote(to).text);
    rows.push({from,to:canUse ? to : null});
  }
  return rows;
}

export function due(g,date,bank) {
  return plan(g,g.dailyTasks[adjacent(date,-1)],bank).filter(row => row.to).map(row => row.to.id);
}

export function yesterday(g,t,bank) {
  const prev = g.dailyTasks[adjacent(t.date,-1)];
  if (!Array.isArray(prev?.revisit)) return [];
  return plan(g,prev,bank).map(({from}) => {
    const id = prev.revisit.find(h => h?.from === from.id)?.to, q = bank.all.get(id);
    const assigned = t.recommendationVersion && Array.isArray(t.revisitIds) && t.revisitIds.includes(id) && t.questionIds.includes(id) && sameSense(from,q);
    return {from, to:assigned ? q : null};
  });
}

export function reviewLine(bank,q) {
  const p = quote(q), work = bank.works[p.work].title, text = p.display || p.text;
  const row = document.createElement('div');
  row.className = 'review-line-item';
  const name = document.createElement('b');
  name.textContent = q.w.term + ' · ' + gloss(q);
  const source = document.createElement('small');
  source.textContent = work.startsWith('《') ? work : '《'+work+'》';
  const line = document.createElement('p');
  let cursor = 0;
  for (const [a,b] of p.spans) {
    const mark = document.createElement('mark');
    mark.textContent = text.slice(a,b);
    line.append(text.slice(cursor,a),mark);
    cursor = b;
  }
  line.append(text.slice(cursor));
  row.append(name,source,line);
  return row;
}
