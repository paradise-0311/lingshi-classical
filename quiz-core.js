import {addTransfers} from './mix.js?v=873e4b89bd79';
export const modes = {single: '看句辨义', meaning: '一词多义', usage: '虚词辨析'};
export const defaults = {mode: 'single', kind: '混合', book: '', work: '', count: 10};
export const storageKey = (window.czSlot.space+"quiz.v3");

export function check(ok) {
  if (!ok) throw new Error('自测数据不一致');
}

// The knowledge catalogue keeps its original sense numbers. Only these two
// entries use examination categories for scoring.
const qiId = 'f58aab3243804', zhiId = 'fb814a004ffb9';
const examSenses = new Map([
  [qiId, ['pronoun', 'pronoun', 'pronoun', 'adverb']],
  [zhiId, ['pronoun', 'attr', 'clause', 'object_front', 'rhythm']]
]);
export const examLabels = Object.freeze({
  pronoun: '代词', adverb: '副词', attr: '助词（的）',
  clause: '助词（用于主谓之间，取消句子独立性）',
  object_front: '助词（宾语前置的标志）', rhythm: '助词（补足音节）'
});

function verifiedUsage(item, source, word, positions) {
  const senses = examSenses.get(item.word);
  const {work, line, sense, spans} = item;
  const anchors = positions?.[[item.word, work, line].join(':')];
  if (!Array.isArray(anchors) || !source || !Number.isInteger(sense) ||
      !senses[sense] || !source.matches[item.word]?.includes(sense) ||
      !Array.isArray(spans) || !spans.length) return null;
  let cursor = 0;
  for (const span of spans) {
    if (!Array.isArray(span) || span.length !== 2) return null;
    const [a, b] = span;
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < cursor ||
        b > source.text.length || source.text.slice(a, b) !== word.term) return null;
    const matches = anchors.filter(v => Array.isArray(v) && v[0] === a && v[1] === b);
    if (matches.length !== 1 || matches[0][2] !== sense) return null;
    cursor = b;
  }
  return senses[sense];
}

export function sameExamUsage(a, b) {
  check(a.w.id === b.w.id && examSenses.has(a.w.id));
  const allowed = examSenses.get(a.w.id);
  check(allowed.includes(a.examUsageKey) && allowed.includes(b.examUsageKey));
  return Number(a.examUsageKey === b.examUsageKey);
}

// Keep the complete line for deduplication. The student sees just the excerpt
// and one verified occurrence, even when the same character appears twice.
function attachTraining(data, parts, works, add) {
  check(data.schema === 1 && /^[a-f0-9]{20}$/.test(data.version) && data.questions.length);
  const sources = new Map(parts.filter(Boolean).map(p => [p.id,p]));
  const excerpts = new Map();
  for (const [key, {item, start, end, at, label, why}] of Object.entries(data.parts)) {
    const source = sources.get(item);
    const stop = at + source.w.term.length;
    check([start,end,at].every(Number.isInteger) && start >= 0 && start <= at && stop <= end &&
      end <= source.text.length && source.spans.some(([a,b]) => a === at && b === stop) &&
      source.text.slice(at,stop) === source.w.term && label.trim() && why.trim());
    excerpts.set(Number(key), {...source, display:source.text.slice(start,end), semantic:label,
      reason:why, lead:'', spans:[[at-start,stop-start]]});
  }
  const group = {id:'composite', kind:'虚词', term:'综合辨析'};
  for (const row of data.questions) {
    const {id, form, answer, different = false, notes, prompt = '', reviewOnly = false} = row;
    const ps = row.parts.map(k => excerpts.get(k));
    check(/^v[a-f0-9]{24}$/.test(id) && ps.length === ({sense:1,match:5,odd:4,groups:8})[form] &&
      new Set(ps.map(p => p.display)).size === ps.length);
    const options = [0,1,2,3], w = form === 'groups' ? group : ps[0].w;
    check(w.kind === '虚词' && (form === 'groups' || ps.every(p => p.w === w)) &&
      (!notes || (notes.length === 4 && notes.every(v => v.trim()))));
    const focus = works[Math.max(...ps.map(p => p.work))].book;
    check(reviewOnly === (form === 'match' && works[ps[0].work].book !== focus));
    const labels = ps.map(p => p.semantic);
    const choiceLabels = row.choices || [];
    let correct;
    if (form === 'sense') {
      check(!different && notes && choiceLabels.length === 4 && new Set(choiceLabels).size === 4);
      correct = options.filter(i => choiceLabels[i] === labels[0]);
    } else if (form === 'odd') {
      check(!different && new Set(labels).size === 2);
      correct = options.filter(i => labels.indexOf(labels[i]) === labels.lastIndexOf(labels[i]));
    } else if (form === 'match') {
      correct = options.filter(i => (labels[i+1] !== labels[0]) === different);
    } else {
      check(new Set(options.map(i => ps[2*i].w.term)).size === 4 &&
        options.every(i => ps[2*i].w.term === ps[2*i+1].w.term));
      correct = options.filter(i => (labels[2*i] !== labels[2*i+1]) === different);
    }
    check(correct.length === 1 && correct[0] === answer);
    const previousParts = row.previousParts?.map(k=>excerpts.get(k));
    if (previousParts) check(previousParts.length===ps.length && previousParts.every(Boolean));
    add({id, form, mode:form === 'sense' ? 'single' : 'usage', focus, reviewOnly, w, parts:ps, previousParts,
      answer, options, different, prompt, notes, choiceLabels});
  }
}
export const originalLines = q => new Set(q.parts.map(p => p.text));
// A paused round must be valid as a whole in either the current or the preceding edition.
export function validateSavedLines(questions) {
  function distinct(prior) {
    const seen=new Set();
    for (const q of questions) for (const p of (prior && q.previousParts || q.parts)) {
      if (seen.has(p.text)) return false;
      seen.add(p.text);
    }
    return true;
  }
  check(distinct(false) || (questions.some(q=>q.previousParts) && distinct(true)));
}

export function makeBank(data, index, texts, training) {
  check(training.base === data.version);
  check(data.schema === 2 && data.version === index.version && index.version === texts.version);
  const words = new Map(index.words.map(w => [w.id, w]));
  const works = texts.works;
  const all = new Map();
  const isolated = [];
  let skippedPairs = 0;
  function add(q) {
    check(!all.has(q.id));
    all.set(q.id, q);
  }
  const parts = data.items.map(item => {
    const {id, word, work, line, sense, spans, options, answer: answerId, prompt, explanation} = item;
    const w = words.get(word);
    const source = works[work]?.lines[line];
    const senses = examSenses.get(word);
    const examUsageKey = senses ? verifiedUsage(item, source, w, data.examPositions) : undefined;
    if (senses && !examUsageKey) {
      isolated.push(id);
      return null; // Preserve the array slot, including for subsequent pairs.
    }
    check(w && source && source.matches[word]?.includes(sense) && w.labels[sense] && spans.length &&
      spans.every(([a, b]) => source.text.slice(a, b) === w.term));
    check(Array.isArray(options) && (senses ? options.length === new Set(senses).size :
      options.length >= 3 && options.length <= 4));
    const ids = options.map(x => x.id), labels = options.map(x => x.label);
    check(ids.every(x => typeof x === 'string' && x) &&
      labels.every(x => typeof x === 'string' && x.trim()) &&
      new Set(ids).size === ids.length && new Set(labels).size === labels.length);
    check(options.some(x => x.id === answerId));
    check(prompt === undefined || (typeof prompt === 'string' && prompt.trim()));
    check(explanation === undefined || (typeof explanation === 'string' && explanation.trim()));
    const choiceLabels = Object.fromEntries(options.map(x => [x.id, x.label]));
    if (senses) {
      const ordered = [...new Set(senses)];
      check(prompt && explanation && ordered.every((key, n) => labels[n] === examLabels[key]) &&
        choiceLabels[answerId] === examLabels[examUsageKey]);
    }
    const {semantic, lead = ''} = item;
    check(typeof semantic === 'string' && semantic.trim() && typeof lead === 'string');
    if (w.term === '其' || w.term === '而') check(prompt && explanation);
    const examFields = senses ? {examUsageKey} : {};
    const reason = typeof item.reason === 'string' ? item.reason.trim() : '';
    const p = {id, w, work, reason, text: source.text, sense, spans, semantic, explanation, lead, ...examFields};
    if (word === qiId) {
      check(typeof item.examClue === 'string' && item.examClue.trim());
      p.examClue = item.examClue;
    }
    let single = p;
    if (item.phrase) {
      const start = p.text.indexOf(item.phrase), end = start + item.phrase.length;
      check(start>=0 && p.text.lastIndexOf(item.phrase)===start && spans.every(([a,b])=>start<=a && b<=end));
      single = {...p, phrase:item.phrase, spans:[[start,end]]};
    }
    if (w.kind === '实词') add({id: 's' + id, mode: 'single', w, parts:[single], options: ids,
      choiceLabels, answer: answerId, reason, prompt: prompt || '', explanation: explanation || '', ...examFields});
    return p;
  });
  // Stored rounds use numeric option IDs. Keep those stable across corrected comparisons.
  const reversed = new Set(data.reversedComparisonLabels || []);
  for (const [i, j] of data.pairs) {
    check(Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < parts.length && j < parts.length);
    const a = parts[i], b = parts[j];
    if (!a || !b) { skippedPairs++; continue; }
    const usage = a.w.kind === '虚词';
    check(a.w === b.w && a.text !== b.text &&
      (usage ? a.w.id.startsWith('f') : a.work !== b.work && a.w.labels.length >= 2));
    if (usage) continue;
    const prompt = a.spans.length + b.spans.length > 2
      ? '比较两句中全部高亮的“' + a.w.term + '”，意思是否相同？' : '';
    const id='p'+[a.id,b.id].sort().join('');
    const same = reversed.has(id) ? 0 : 1;
    add({id, mode:'meaning', w:a.w, parts:[a,b], options:[same,1-same],
      choiceLabels:{[same]:'意思相同',[1-same]:'意思不同'},
      prompt, answer:a.semantic === b.semantic ? same : 1-same});
  }
  attachTraining(training, parts, works, add);
  const legacyLines = new Map(parts.filter(Boolean).map(p => [p.id,p.text]));
  return {all, transfers:addTransfers(all), works, version:training.version, isolated, skippedPairs, legacyLines};
}

export function candidates(bank, settings) {
  const {mode, kind, book, work} = settings;
  return [...bank.all.values()].filter(q => {
    if (q.extra || q.transfer || q.mode !== mode || (mode === 'single' && kind !== '混合' && kind !== q.w.kind)) return false;
    if (!q.form) return q.parts.every(p => (!book || bank.works[p.work].book === book) &&
      (mode === 'meaning' || work === '' || String(p.work) === work));
    if (book && (q.focus !== book || q.reviewOnly)) return false;
    if (!work) return true;
    const anchors = q.form === 'match' ? q.parts.slice(0,1) : q.parts;
    return anchors.some(p => String(p.work) === work && bank.works[p.work].book === q.focus);
  });
}

export function shuffle(values, random = Math.random) {
  const a = values.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Rotate through words so words with many possible pairs do not dominate a round.
function varied(pool, random) {
  const buckets = new Map();
  for (const q of pool) {
    if (!buckets.has(q.w.id)) buckets.set(q.w.id, []);
    buckets.get(q.w.id).push(q);
  }
  let groups = [...buckets.values()].map(group => shuffle(group, random));
  const order = [];
  while (groups.length) {
    for (const group of shuffle(groups, random)) order.push(group.pop());
    groups = groups.filter(group => group.length);
  }
  return order;
}

// If a greedy draw falls short, pair disjoint original sentences.
function fillMatching(order, limit) {
  const graph = [], vertices = new Map();
  function vertex(text) {
    if (!vertices.has(text)) {
      vertices.set(text, graph.length);
      graph.push(new Map());
    }
    return vertices.get(text);
  }
  for (const q of order) {
    const a = vertex(q.parts[0].text);
    const end = vertex(q.parts[1]?.text ?? q.parts[0]);
    if (!graph[a].has(end)) {
      graph[a].set(end, q);
      graph[end].set(a, q);
    }
  }
  const n = graph.length, mate = Array(n).fill(-1);
  function augment(root) {
    const parent = Array(n).fill(-1), base = graph.map((_, i) => i);
    const queue = [root], used = new Set(queue);
    function enqueue(v) {
      if (!used.has(v)) { used.add(v); queue.push(v); }
    }
    function ancestor(a, b) {
      const path = new Set();
      while (true) {
        a = base[a];
        path.add(a);
        if (mate[a] < 0) break;
        a = parent[mate[a]];
      }
      while (!path.has(base[b])) b = parent[mate[base[b]]];
      return base[b];
    }
    function shrink(a, b) {
      const common = ancestor(a, b), cycle = new Set();
      function trace(v, child) {
        while (base[v] !== common) {
          cycle.add(base[v]);
          cycle.add(base[mate[v]]);
          parent[v] = child;
          child = mate[v];
          v = parent[child];
        }
      }
      trace(a, b);
      trace(b, a);
      for (let i = 0; i < n; i++) if (cycle.has(base[i])) {
        base[i] = common;
        enqueue(i);
      }
    }
    for (const a of queue) {
      for (const b of graph[a].keys()) {
        if (base[a] === base[b] || mate[a] === b) continue;
        if (b === root || (mate[b] >= 0 && parent[mate[b]] >= 0)) {
          shrink(a, b);
        } else if (parent[b] < 0) {
          parent[b] = a;
          if (mate[b] >= 0) { enqueue(mate[b]); continue; }
          for (let v = b; v >= 0;) {
            const p = parent[v], next = mate[p];
            mate[p] = v;
            mate[v] = p;
            v = next;
          }
          return true;
        }
      }
    }
    return false;
  }
  let size = 0;
  for (let i = 0; i < n && size < limit; i++) if (mate[i] < 0 && augment(i)) size++;
  return mate.flatMap((m, i) => m > i ? [graph[i].get(m)] : []);
}

export function draw(pool, limit, random = Math.random) {
  let order = varied(pool, random);
  if (order.length && order.every(q => q.mode === 'single')) {
    const real = order.filter(q => q.w.kind === '实词');
    const other = order.filter(q => q.w.kind === '虚词');
    const [a, b] = random() < .5 ? [real, other] : [other, real];
    order = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i]) order.push(a[i]);
      if (b[i]) order.push(b[i]);
    }
  }
  const used = new Set(), picks = [];
  for (const q of order) {
    if (q.parts.some(p => used.has(p.text))) continue;
    picks.push(q);
    q.parts.forEach(p => used.add(p.text));
    if (picks.length === limit) return picks;
  }
  if (order.every(q => q.parts.length <= 2)) {
    return order.some(q => q.parts.length === 2) ? fillMatching(order, limit) : picks;
  }
  // Four- to eight-sentence questions cannot be matched as two endpoints.
  let best = picks;
  for (let i = 0; i < 12 && best.length < limit; i++) {
    const trial = shuffle(order, random), batch = [];
    if (i % 3 === 0) trial.sort((a,b) => a.parts.length-b.parts.length);
    used.clear();
    for (const q of trial) {
      if (q.parts.some(p => used.has(p.text))) continue;
      batch.push(q);
      q.parts.forEach(p => used.add(p.text));
      if (batch.length === limit) break;
    }
    if (batch.length > best.length) best = batch;
  }
  return best;

}

// These are current states of distinct questions. Attempts have no per-word log.
export function progress(record, bank) {
  const kinds = new Map(), training = new Map();
  function bucket(map, key, q, wrong) {
    if (!map.has(key)) map.set(key, {key, mastered: 0, wrong: []});
    const row = map.get(key);
    if (wrong) row.wrong.push(q);
    else row.mastered++;
  }
  for (const group of ['wrong', 'mastered']) {
    for (const id of record[group]) {
      const q = bank.all.get(id);
      bucket(kinds, q.w.kind, q, group === 'wrong');
      bucket(training, q.mode, q, group === 'wrong');
    }
  }
  return {kinds, training};
}

export function fresh(version) {
  return {schema: 2, version, completed: 0, answered: 0, correct: 0, last: 0,
    wrong: [], mastered: [], settings: {...defaults}, round: null};
}

export function begin(record, picks, review = false, random = Math.random) {
  check(!record.round && picks.length && new Set(picks.map(q=>q.id)).size===picks.length &&
    (picks.length<=30 || review || record.settings?.mode==='mixed' && record.settings.work!=='' ));
  record.round = {review, index: 0, answers: [],
    queue: picks.map(q => ({id: q.id, order: shuffle(q.options, random)}))};
}

export function answer(record, q, value, now = Date.now()) {
  const r = record.round;
  check(r.queue[r.index].id === q.id && r.answers.length === r.index);
  if(value===-1 && q.extra?.kind==='short'){
    r.answers.push(-1);
    if(r.answers.length===r.queue.length&&r.answers.some(a=>a!==-1))record.completed++;
    return;
  }
  check(q.options.includes(value));
  r.answers.push(value);
  record.answered++;
  record.last = now;
  const success = q.answer === value;
  if (success) record.correct++;
  record.wrong = record.wrong.filter(id => id !== q.id);
  record.mastered = record.mastered.filter(id => id !== q.id);
  record[success ? 'mastered' : 'wrong'].push(q.id);
  if (r.answers.length === r.queue.length) record.completed++;
}

export function next(record) {
  const r = record.round;
  check(r.answers.length === r.index + 1);
  if (r.answers.length === r.queue.length) record.round = null;
  else r.index++;
}

function exactKeys(obj, template) {
  check(Object.keys(obj).sort().join('|') === Object.keys(template).sort().join('|'));
}

// A prior answered queue cannot be replayed with new option IDs or scoring.
// Preserve lifetime totals. Never infer old answers from the new correct key.
function migrate(s, bank) {
  const earlier = s.version === '68f2f0ab489294b458b7';
  // 1.1.2.4 and the 1.1.2.5 preview already used exam scoring for 其 and 之.
  // Retained IDs keep their keys. Drop withdrawn singles and pairs in keep().
  const reviewed = ['07cbb773a72f86e477cd', 'a30de2fac167df484d0b','7dbc45d92dd11c7ca02e'].includes(s.version);
  check(s.schema === 2 && (reviewed || earlier || s.version === 'ac737674cd9c73c2fd5c'));
  check(Array.isArray(s.wrong) && Array.isArray(s.mastered));
  const seen = new Set();
  function keep(id, mastered) {
    const q = bank.all.get(id);
    if (!q || seen.has(id)) return false;
    if (earlier && mastered && ['其', '而'].includes(q.w.term)) return false;
    if (!reviewed && q.w.id === qiId) {
      if (q.mode === 'single') return false;
      const [a, b] = q.parts;
      if (Number(a.semantic === b.semantic) !== sameExamUsage(a, b)) return false;
    }
    seen.add(id);
    return true;
  }
  s.wrong = s.wrong.filter(id => keep(id, false));
  s.mastered = s.mastered.filter(id => keep(id, true));
  s.round = null;
  s.version = bank.version;
}

export function restore(raw, bank) {
  const s = JSON.parse(raw);
  exactKeys(s, fresh(bank.version));
  if (s.version !== bank.version) migrate(s, bank);
  check(s.schema === 2 && s.version === bank.version);
  for (const k of ['completed','answered','correct','last']) {
    check(Number.isSafeInteger(s[k]) && s[k] >= 0);
  }
  check(s.completed <= s.answered && s.correct <= s.answered &&
    s.last <= 8640000000000000 && Boolean(s.answered) === Boolean(s.last));
  check(Array.isArray(s.wrong) && Array.isArray(s.mastered));
  const ids = [...s.wrong, ...s.mastered];
  check(ids.length <= s.answered && new Set(ids).size === ids.length && ids.every(id => bank.all.has(id)));
  const f = s.settings;
  exactKeys(f, defaults);
  check((Object.hasOwn(modes, f.mode) || f.mode==='mixed') && ['混合','实词','虚词'].includes(f.kind) &&
    [10,20,30].includes(f.count) && (f.book === '' || bank.works.some(w => w.book === f.book)) &&
    (f.work === '' || bank.works.some((w, i) => String(i) === f.work && (!f.book || w.book === f.book))));
  if (!s.round) { check(s.round === null); return s; }
  const {queue, index, answers, review} = s.round;
  exactKeys(s.round, {queue, index, answers, review});
  const mixed=f.mode==='mixed',one=mixed&&f.work!=='';
  check(Array.isArray(queue) && queue.length > 0 && queue.length <= bank.all.size &&
    (one || review || queue.length<=f.count) && new Set(queue.map(row=>row.id)).size===queue.length &&
    Number.isInteger(index) && index >= 0 && index < queue.length &&
    Array.isArray(answers) && [index, index + 1].includes(answers.length) && answers.filter(a=>a!==-1).length <= s.answered &&
    typeof review === 'boolean');
  const allowed = review ? null : new Set(mixed?restorableCandidates(bank,f):candidates(bank, f));
  const saved=[];
  const wrong = new Set(s.wrong), mastered = new Set(s.mastered);
  queue.forEach(({id, order}, i) => {
    exactKeys(queue[i], {id, order});
    const q = bank.all.get(id);
    check(q && Array.isArray(order) && order.length === q.options.length &&
      new Set(order).size === order.length && order.every(v => q.options.includes(v)));
    const previousWork = q.previousParts && f.work !== '' && f.mode===q.mode &&
      (!f.book || q.focus===f.book && !q.reviewOnly) &&
      (q.form==='match'?q.previousParts.slice(0,1):q.previousParts)
        .some(p=>String(p.work)===f.work && bank.works[p.work].book===q.focus);
    check(review ? i < answers.length || wrong.has(id) : allowed.has(q) || previousWork);
    saved.push(q);
    if (i < answers.length) {
      if(answers[i]===-1){check(q.extra?.kind==='short');return}
      check(order.includes(answers[i]));
      check((answers[i] === q.answer ? mastered : wrong).has(id));
    }
  });
  if(!mixed&&!review)validateSavedLines(saved);
  return s;
}

// Additional material is available to voluntary practice and its review queue only.
export function attachPractice(bank, rows) {
  const names={short:'short',sense:'single',poly:'meaning',infer:'infer',error:'error',particle:'usage',usage:'flex'};
  check(rows.length===460);
  for(const item of rows){
    const {id,work,kind,word,choices,correct=0,reference,quotes}=item;
    const focus=work===39?'九下':bank.works[work].book;
    const w={id:'practice:'+word,term:word,kind:kind==='particle'?'虚词':kind==='error'?'综合':'实词'};
    const options=choices?choices.map((_,i)=>i):[0,1];
    check(!bank.all.has(id)&&names[kind]&&options.includes(correct));
    const parts=(quotes.length?quotes:[[work,choices[correct]]]).map(([src,line])=>({
      w,work:Number.isInteger(src)?src:work,text:line.replace(/[\[\]]/g,'')
    }));
    bank.all.set(id,{id,mode:names[kind],focus,w,parts,extra:item,options,answer:correct,
      choiceLabels:choices||[reference,'']});
  }
}
export function shortGrade(item,raw){
  const value=raw.normalize('NFKC').replace(/[\s，。；、,;.!！：“”‘’"'：:？?（）()《》]/gu,'');
  return item.accept.includes(value)?0:item.reject.includes(value)?1:-1;
}
function restorableCandidates(bank,f){
  const single=f.work!=='', volume=single?bank.works[Number(f.work)]?.book:f.book;
  // All exercises attached to this lesson, including comparisons. Cross-volume
  // pairs without a primary lesson remain available in the multi-volume pool.
  return [...bank.all.values()].filter(q=>{
    if(q.transfer)return false;
    if(q.extra)return single?String(q.extra.work)===f.work:!volume||q.focus===volume;
    if(q.form){
      if(volume&&(q.focus!==volume||q.reviewOnly))return false;
      return !single||(q.form==='match'?q.parts.slice(0,1):q.parts).some(p=>String(p.work)===f.work);
    }
    if(volume&&!q.parts.every(p=>bank.works[p.work].book===volume))return false;
    return !single||q.parts.some(p=>String(p.work)===f.work);
  });
}
// Only the reviewed subset is offered in new voluntary rounds. The bank
// keeps every stable ID for resuming rounds, wrong answers and history.
const selectedPractice=new Set([
  'cx100-001','cx100-002','cx100-003','cx100-004',
  'cx100-005','cx100-006','cx100-007','cx100-008',
  'cx100-009','cx100-010','cx100-011','cx100-012',
  'cx100-013','cx100-014','cx100-015','cx100-016',
  'cx100-017','cx100-018','cx100-019','cx100-020',
  'cx100-021','cx100-022','cx100-023','cx100-024',
  'cx100-025','cx100-026','cx100-027','cx100-028',
  'cx100-029','cx100-030','cx100-031','cx100-032',
  'cx100-033','cx100-034','cx100-035','cx100-037',
  'cx100-038','cx100-039','cx100-040','cx100-041',
  'cx100-042','cx100-043','cx100-044','cx100-045',
  'cx100-046','cx100-047','cx100-048','cx100-049',
  'cx100-050','cx100-051','cx100-052','cx100-053',
  'cx100-054','cx100-055','cx100-056','cx100-057',
  'cx100-058','cx100-059','cx100-060','cx100-061',
  'cx100-062','cx100-063','cx100-064','cx100-065',
  'cx100-066','cx100-067','cx100-068','cx100-069',
  'cx100-070','cx100-071','cx100-072','cx100-073',
  'cx100-074','cx100-075','cx100-076','cx100-077',
  'cx100-078','cx100-079','cx100-080','cx100-081',
  'cx100-082','cx100-083','cx100-084','cx100-085',
  'cx100-086','cx100-087','cx100-088','cx100-089',
  'cx100-090','cx100-091','cx100-092','cx100-093',
  'cx100-094','cx100-095','cx100-096','cx100-097',
  'cx100-098','cx100-099','cx100-100','cx360-001',
  'cx360-002','cx360-003','cx360-004','cx360-005',
  'cx360-006','cx360-007','cx360-008','cx360-009',
  'cx360-010','cx360-011','cx360-012','cx360-013',
  'cx360-014','cx360-015','cx360-016','cx360-017',
  'cx360-018','cx360-019','cx360-020','cx360-021',
  'cx360-022','cx360-023','cx360-024','cx360-025',
  'cx360-026','cx360-027','cx360-028','cx360-029',
  'cx360-030','cx360-031','cx360-032','cx360-034',
  'cx360-035','cx360-036','cx360-037','cx360-038',
  'cx360-039','cx360-040','cx360-041','cx360-042',
  'cx360-043','cx360-044','cx360-045','cx360-046',
  'cx360-047','cx360-048','cx360-049','cx360-051',
  'cx360-052','cx360-053','cx360-054','cx360-055',
  'cx360-056','cx360-057','cx360-058','cx360-059',
  'cx360-060','cx360-061','cx360-062','cx360-063',
  'cx360-064','cx360-065','cx360-066','cx360-067',
  'cx360-069','cx360-070','cx360-071','cx360-072',
  'cx360-073','cx360-074','cx360-075','cx360-076',
  'cx360-077','cx360-078','cx360-079','cx360-080',
  'cx360-082','cx360-083','cx360-084','cx360-085',
  'cx360-086','cx360-087','cx360-089','cx360-090',
  'cx360-091','cx360-092','cx360-093','cx360-094',
  'cx360-095','cx360-096','cx360-097','cx360-098',
  'cx360-099','cx360-100','cx360-101','cx360-102',
  'cx360-103','cx360-104','cx360-105','cx360-106',
  'cx360-107','cx360-108','cx360-109','cx360-111',
  'cx360-112','cx360-113','cx360-114','cx360-115',
  'cx360-116','cx360-117','cx360-118','cx360-119',
  'cx360-120','cx360-122','cx360-123','cx360-124',
  'cx360-125','cx360-126','cx360-127','cx360-128',
  'cx360-129','cx360-130','cx360-131','cx360-132',
  'cx360-133','cx360-134','cx360-135','cx360-136',
  'cx360-137','cx360-138','cx360-139','cx360-140',
  'cx360-141','cx360-142','cx360-143','cx360-144',
  'cx360-145','cx360-147','cx360-148','cx360-149',
  'cx360-150','cx360-151','cx360-152','cx360-153',
  'cx360-154','cx360-155','cx360-156','cx360-157',
  'cx360-158','cx360-159','cx360-160','cx360-161',
  'cx360-162','cx360-163','cx360-164','cx360-165',
  'cx360-166','cx360-167','cx360-168','cx360-169',
  'cx360-170','cx360-171','cx360-172','cx360-174',
  'cx360-175','cx360-176','cx360-177','cx360-178',
  'cx360-179','cx360-180','cx360-181','cx360-182',
  'cx360-183','cx360-184','cx360-185','cx360-186',
  'cx360-187','cx360-188','cx360-189','cx360-190',
  'cx360-191','cx360-192','cx360-193','cx360-194',
  'cx360-195','cx360-196','cx360-197','cx360-198',
  'cx360-199','cx360-200','cx360-201','cx360-202',
  'cx360-203','cx360-204','cx360-205','cx360-206',
  'cx360-207','cx360-208','cx360-209','cx360-210',
  'cx360-211','cx360-212','cx360-213','cx360-214',
  'cx360-215','cx360-216','cx360-217','cx360-218',
  'cx360-219','cx360-220','cx360-221','cx360-222',
  'cx360-223','cx360-224','cx360-225','cx360-226',
  'cx360-227','cx360-228','cx360-229','cx360-230',
  'cx360-231','cx360-232','cx360-233','cx360-234',
  'cx360-235','cx360-237','cx360-238','cx360-239',
  'cx360-240','cx360-241','cx360-242','cx360-243',
  'cx360-244','cx360-245','cx360-246','cx360-249',
  'cx360-250','cx360-251','cx360-252','cx360-253',
  'cx360-254','cx360-255','cx360-256','cx360-257',
  'cx360-258','cx360-259','cx360-260','cx360-261',
  'cx360-262','cx360-263','cx360-264','cx360-265',
  'cx360-266','cx360-267','cx360-268','cx360-269',
  'cx360-270','cx360-271','cx360-272','cx360-273',
  'cx360-275','cx360-276','cx360-277','cx360-278',
  'cx360-279','cx360-280','cx360-281','cx360-283',
  'cx360-284','cx360-285','cx360-286','cx360-287',
  'cx360-288','cx360-289','cx360-290','cx360-291',
  'cx360-292','cx360-293','cx360-294','cx360-295',
  'cx360-296','cx360-297','cx360-298','cx360-299',
  'cx360-300','cx360-301','cx360-302','cx360-303',
  'cx360-304','cx360-305','cx360-306','cx360-307',
  'cx360-308','cx360-309','cx360-310','cx360-311',
  'cx360-312','cx360-313','cx360-314','cx360-315',
  'cx360-316','cx360-317','cx360-318','cx360-319',
  'cx360-320','cx360-321','cx360-322','cx360-323',
  'cx360-324','cx360-325','cx360-326','cx360-327',
  'cx360-328','cx360-329','cx360-330','cx360-331',
  'cx360-332','cx360-333','cx360-334','cx360-335',
  'cx360-336','cx360-337','cx360-338','cx360-339',
  'cx360-340','cx360-341','cx360-342','cx360-343',
  'cx360-344','cx360-345','cx360-346','cx360-347',
  'cx360-348','cx360-349','cx360-350','cx360-351',
  'cx360-352','cx360-353','cx360-354','cx360-355',
  'cx360-356','cx360-357','cx360-358','cx360-359',
  'cx360-360','p051aa9833958026b634eea2fa359125c33e11db2','p0a9b3a83cfdc08accd7e893ac822352395e0bbdd','p0e9a7032f4bf3de92b9ef50f934a04bca9517104',
  'p113699780ee0689deb40e447329bd75809c6b47d','p1333ff700f211588d9cee7ffb73948d3462f4e32','p1333ff700f211588d9cee870506455339d80cd39','p16475d5cc67d739c83a38e007f37adc33317a376',
  'p19e920a1e9f3ceda094f9caeb6546767a15b7b15','p1ada3c402ed398b23e44479e0c698ea1883af7ad','p1b0e70f88b83b04a4ce87e231b2b410c0b4aa604','p1d0bd95e672d7f86c39a31e5dceb9bdfefe48968',
  'p1d0bd95e672d7f86c39aa70408aa52100e284462','p1db93f376b20b5462062b661276d86bbc4ab09a2','p237bf858a399255a53abc6a70f92edb89f8dad1e','p247242ba951ab91382838d0a5953c229c545cc3e',
  'p248bdc82d44a54ae064ab80c87f52b62c5a82a13','p2b546435fbfb26b234787db1d05a363d5fa7c196','p2b546435fbfb26b234788d0b9500f0589d2253eb','p2b546435fbfb26b23478d0feffc074671a19b80c',
  'p2c63744fe78d285d9514479e0c698ea1883af7ad','p2c63744fe78d285d95144a937946d0eab38317f8','p2c63744fe78d285d9514a70408aa52100e284462','p2d44532d314026c6ac612e53a80cb28b5a12e00b',
  'p2d78273ac90fb7a5bf21ad2984a8603f4785e7af','p316a0e3a1b1797b23ccb5b10d20db65cd2a31b3f','p333648fbd6faf98b3ddc61759222ab19a0c516c6','p342de090e20056e17f1bfb420d6c9d1178ee9138',
  'p387afd747463a537b863a036d94ce485f983e09f','p387afd747463a537b863fa431f7d4b4fea192523','p3da0024a810e1b0fd73ac117e845b02c342a1b7f','p43d53c462f8503dee079bdde103edd27e5d0a916',
  'p47eb0c1f74a8aad74e0a9aa1c3a4506071097361','p47eb0c1f74a8aad74e0afb5d86f9096e22d94782','p5270028a2152cd17278ca036d94ce485f983e09f','p530621fc64744e40350fad2984a8603f4785e7af',
  'p55f530e684dcd65f577ec82ef1caa9dda8e7d46c','p56a36a3d2a84288bf38ce17b9bd3971cc00a15a8','p5b54110d752c2ba6f4d5a4343f8538c57bb5acd0','p634ea55d384abdbe9efa9caeb6546767a15b7b15',
  'p6a07a03a9a393d6c11aae307a3bc6f44fe626d55','p71d7713561af32715d679b79728cd0039bbc3e39','p71d7713561af32715d67a4343f8538c57bb5acd0','p71d7713561af32715d67ee2bd9dc1c598fcb4ebb',
  'p838e4c5c6a7e360d41f6ca70ea7ba38c1db1684b','p85733f3089447ddb97b3dfc8d9a87be89055ef3e','p88d7fd7f1bfe4a93340ae447329bd75809c6b47d','p8d0b9500f0589d2253ebd0feffc074671a19b80c',
  'p9b79728cd0039bbc3e39b369a70f8df41c94f0b4','pa70408aa52100e284462d38d51289c1b241b9c46','pa89d8945730402c3a691c82ef1caa9dda8e7d46c','pa89d8945730402c3a691f025833c57e69956c8bb',
  'pab697371e9a70a231449dfc8d9a87be89055ef3e','pb369a70f8df41c94f0b4ee2bd9dc1c598fcb4ebb','pbd8e6dd42b298079acd7d38d51289c1b241b9c46','pbdde103edd27e5d0a916bf2e492a7e7927543806',
  'pbf1e20cf28f3999fb72ff5485fbca8e2cf45efbf','pc04f7c3ab0ddbfae2398dd6a2947379a1852a5a9','pc260865f7246c49a9cf7e2c061d85389e66a6cd4','pd0feffc074671a19b80cfa431f7d4b4fea192523',
  'pe7ffb73948d3462f4e32e870506455339d80cd39','pe9c454d269116e5d8f32feaf4515663c273152a1','s009c84d58fb36ddce454','s021940c4ab2d6daed9b6',
  's023985abfc9081c3ea49','s0334c0afa48c95fbe388','s04551f3427f61e36ded3','s0469f89317694d9ff2c0',
  's04c4a4f90429d0133a3a','s051aa9833958026b634e','s053b4e8c4145048a27b0','s057691e70bbdf79256bb',
  's05f228240d582c8e66a3','s0655bb27221de65304da','s066f1e3f3053fe9d1040','s0670cb56b1cefd8289d5',
  's071d63501b764b1e2305','s081006d36b5c5f6d535e','s085ae79cceccf21926cc','s08c3a86ed01cc42833fe',
  's09e00274025ba1b4312c','s0a9b3a83cfdc08accd7e','s0b29eef5bbc4e92ade75','s0bb895362315d3c101cc',
  's0d0d6055b13ff7bddfb0','s0dbc70f5c336450bfcce','s0dcacdb4853d427e9a83','s0dcf445d3fbbe9a0ac42',
  's0e9a7032f4bf3de92b9e','s0ebfbc22ee0ef5db8785','s0ec13f6e05377612f69b','s0ec52452aefa5095cad6',
  's0ed8d6e4ce636c856646','s0f386160dcf83f70cee9','s10921c1c0bcc6a5ebd69','s10a8fa69250b6b2976a1',
  's10aa6eec72706350028d','s10f16925a8afbcc3bcf5','s113699780ee0689deb40','s118091ac37db778b38c9',
  's11cfcde49065e15cbc6f','s12456b86ec3adabbcaf2','s12cee6652abac30a36b3','s133b501e130a519507cd',
  's149164146411013e90f8','s154cad48711b31cab0ee','s16475d5cc67d739c83a3','s183a2336fc0ddeac8a15',
  's1891e1af2f80215b2620','s1930bdf52102ba211031','s19800ee7f296e30d48c0','s19ab86461a004301bcdc',
  's19e78f6d36b591278183','s19e920a1e9f3ceda094f','s1b0e70f88b83b04a4ce8','s1be25b3ef31a43e6eaf9',
  's1bfde08f3cb7d515a3e1','s1d0bd95e672d7f86c39a','s1df9ce0f0c7031111e34','s1ea25425b1ae08dbb7be',
  's1f1a36a1cb43199e5d4c','s2030808751679944b6b6','s21131308a0e7c9650719','s22014e8e61cf42292f77',
  's2250d2c123b13685245f','s237bf858a399255a53ab','s24003ab8dd200805505b','s240981d158eb1eb87c55',
  's247242ba951ab9138283','s248106ca9a9b8cc53aba','s248bdc82d44a54ae064a','s24eb2e1f2b1fef46c001',
  's261a5a6e59a122323d8c','s26a7742606f7dc2c5f0a','s283c439a4cb44836ef94','s28620fc36e247384519b',
  's2890dde2bbf03c33bb58','s291f25adf209db1c974b','s2967ee462e87c612ecf1','s297ada513c28e1bf9a2f',
  's2a8baa5276e367ffc9f1','s2b546435fbfb26b23478','s2cf174e46d851df650c2','s2d2da3847f3365f78a8d',
  's2d44532d314026c6ac61','s2d78273ac90fb7a5bf21','s2db128b0d278e78470d1','s2dd45390fa1c5355d439',
  's2e4c1d7a66ca18cca23e','s2e4c6e34344f9fdbb0dc','s2e53a80cb28b5a12e00b','s2e9f28e1759c989e3682',
  's2eb7274c7bcba612699d','s3056e77c7bc9263f5f85','s316a0e3a1b1797b23ccb','s31e5dceb9bdfefe48968',
  's3235edcffeeefd658018','s3238e7567d8c32b27d31','s3278583dbae61460e9b4','s328f362c5101a88f5ca1',
  's32c698dae3fa305e7b0b','s32c93f9d8614eeb6e7b5','s333648fbd6faf98b3ddc','s33c8e2bd77cb8e0f8655',
  's33d510045ae80dbb730f','s342de090e20056e17f1b','s36a6fadb0383dcf4d7b6','s36cff5321be52cc3a44f',
  's37412d0e24031b769e7e','s3757727b72fcc08d3309','s37f898a0ea2696eeecea','s383f1f597233329dd4b7',
  's3840331825a95c65f43d','s387afd747463a537b863','s38cab0be1bead1be29ed','s396db55c47954969176d',
  's397a162a30d062e75bef','s3aa6a41fc5ab8209f84d','s3aa7acf4a77531932a26','s3cb18f9038f8cae8d45d',
  's3d70ba55a764c800810e','s3d8bb8dadc8e828f9df9','s3da0024a810e1b0fd73a','s3e150b810b741efea0c4',
  's4025a241ef4491e40e3a','s423c4c1e4fd20127876e','s42d47af94f1088799ba6','s436257f097e52177fdfc',
  's438e04b2ae8fefbd6763','s439e0ccdf3d7d0dc29a9','s43d53c462f8503dee079','s43fb4482487b6d93206a',
  's44cc52b59f29d465fcb3','s45061876d4a09d0b37ae','s462816e1d67c0b980b64','s46558ad75df82304e5d6',
  's474aa153ea32f61f17c1','s479e0c698ea1883af7ad','s47e798d4f32a06fd2a52','s47eb0c1f74a8aad74e0a',
  's481b3d4b6e9c2565dfa4','s48cf70a724e65fcb08e6','s493775e426471cea7564','s4964abb3fa460219e66b',
  's49e6f2dd137bd0281dde','s4a937946d0eab38317f8','s4b26cd37eb6a433958bc','s4b647d5f7156427d38d5',
  's4b9e71ea2facca8feb1b','s4be8ad4ad36646031d0d','s4beeb3b818098392e040','s4c3b93c447b92d988384',
  's4cab699862ffbf783cda','s4cb586b68a0fdc5321cb','s4cf840a0497b871c91ca','s4de0b0793e07df9dff9e',
  's4eb34b7e8104dab7a5b4','s4f53f715b56d80686dfc','s4f583ea46b3dc66785e0','s4f81580b992d63656e45',
  's514b95699d16ed07f312','s51bb7fae503c53586975','s520931c4f224c6e3c0ab','s5270028a2152cd17278c',
  's52ec337ee34d54ed326b','s530621fc64744e40350f','s53fc5bdabe8b0bba6515','s541d75264b0ed0d9fd79',
  's543d8ee17a9656ad3af8','s55f530e684dcd65f577e','s5657a240c465e19344a6','s579e37eb01e1801f7b3e',
  's583751e535b7f3fe421f','s59ba92dd675df74be0cf','s59fdd96a2567339b3cf8','s5ae93d2368278d80be05',
  's5b015426410e122fcaa2','s5b10d20db65cd2a31b3f','s5b54110d752c2ba6f4d5','s5baba524205ec2fe7671',
  's5c16b07b23eee7095311','s5c193f86d50053f3b527','s5c8e0cd3a019912e84b6','s5daea3298b23cff320ec',
  's5e2bd28ad6bc221ed7ad','s5e7f3650fc302ed5ff3e','s5e802340abdda1e68047','s5f5c01277aace0833914',
  's60752c0e9e71d37fbedc','s60b45395aae9d10c7ddc','s61759222ab19a0c516c6','s61b203af468b1d0eca72',
  's6397235154d3d3ec738f','s642a149f4bd6fedca7e5','s644c05df89409ea34000','s64a36ea2be57b27aecbc',
  's64d88c779ceb705495f4','s66f5bad72d20aad79a57','s690b2d844bcbdb25865b','s6998eabd8d1eccddae7d',
  's69a4d154191cc310e87d','s6a07a03a9a393d6c11aa','s6ca9c6aa85dc5579b9c4','s6d0b07fe49e75da5d1ca',
  's6e9d726c0f9aa63edced','s6eeac62501a79aa3c973','s6f8b26b0a6693171aebe','s70609b45726683ca3079',
  's716df7c35025f7475de1','s718f6f9e5928083770da','s71a1d78d0790453c5034','s71d7713561af32715d67',
  's7215172d4318eea95565','s72cf9f0534d32c005d54','s734a608513e1e5dcc4bc','s734a714cc2d3406fafa0',
  's736ff669e713dc0b6d4d','s73a7a1cf75710f603b4b','s73d59383388fd753b36a','s749b26f9364be689e95e',
  's749b8d6bc87dc0f4d8af','s7532cf9dbfc7b0259bc3','s757a33d614096c60cb8b','s7585d6b5de888f134502',
  's75dbfb0a7e4c4801dc9c','s76b2726f8c61bda27ec1','s76f18c83d0b69b94c714','s77a45bd8bba8462017dc',
  's78005e37e062a4d586f0','s780574e69d3d64334c15','s78cc201ea9c32000ba89','s7995185c9684eab7fc5c',
  's79ac354ee17899cdbe31','s79fcf7f711249c4fce9e','s7ad7159b05b08b89545e','s7b3118f13d5377e05ee6',
  's7b3e73c1c5fffe1aaaf4','s7bf28d5dc235f9351a96','s7d56654acb6e25858985','s7dafd105a8320b85ce0d',
  's7db1d05a363d5fa7c196','s7dde12c9c46c2385ce88','s7e231b2b410c0b4aa604','s7e513651cc797c9c37be',
  's7fa94d1ff32a83bdf666','s7fcb6387406fa58a296e','s7fd089c6e2f446402703','s807e6ae109be530d2c87',
  's80cf8491e7d4797eaf9a','s81a10f3f711236e1c0da','s82a78ddee68a18d4bb99','s837c1294d25c14a410a1',
  's838e4c5c6a7e360d41f6','s848f07b25e18f0ddadf8','s85438efabdf96e305fd4','s8550179752686076b904',
  's85733f3089447ddb97b3','s85f40914b43edda70000','s8651741478547bdbae79','s8808fa647522b904328d',
  's88d7fd7f1bfe4a93340a','s893ac822352395e0bbdd','s8a342a31117543b0d641','s8a3c57128c3d3ebc3a47',
  's8a61cb7f7f0f1a46b71c','s8a692ade9aac462316c2','s8c2f8faa111af7ba71a5','s8c7c70b4ec7acf9af010',
  's8cb4ee600c014b375b3a','s8cfa790d1c92fa782186','s8d0b9500f0589d2253eb','s8d570638d5931a509d17',
  's8e007f37adc33317a376','s8e66cb75e7ef80cc5493','s8f0afb59a4ef54deb37b','s8fb06cef7598d1899c9f',
  's8fb8278d456980232d19','s909fc88508759f51fce8','s90a0aff1ac6a032d8a7d','s913913890cf423951242',
  's91403f4c907bc31fc250','s914507d6987480dd8cf8','s92476be454b98910ab84','s9263f35ddb18187682de',
  's92bf66002dd690011361','s930fb89c5e94e54ee50e','s944ab76887576c542eee','s964886e7de94a1a91f88',
  's9668c9df97fdd4f0cdcb','s9670154108d987d16dac','s96758f894c44816c2f54','s96c7099acbab8ab58a9a',
  's96d385911bf98c9ad16d','s9847cf84b44abf6c178a','s9aa1c3a4506071097361','s9b3439adee64313be3cd',
  's9b79728cd0039bbc3e39','s9bdd2d38e7beeaf536ae','s9caeb6546767a15b7b15','s9d1ed7c90708a251a2b6',
  's9ec76d38e66c9c2fb0ec','s9f4bafa6fe43be203a20','sa0253d1af1723351d822','sa036d94ce485f983e09f',
  'sa05b4b5d97b0bb51d628','sa0fea03ea66a9f68be7a','sa1c6cc3d76e09eaf0b23','sa1efed3cb126778d8ffb',
  'sa3e78150da147ac2314f','sa3faa9c16532369094eb','sa4c9be7ceeaeb3fed714','sa4d7de2a756d0b8cb2bb',
  'sa50efad85f1bce6ae263','sa66d851aeaa28f9220ec','sa6abdbf083761094c4d2','sa70408aa52100e284462',
  'sa860639b39ca756ca637','sa89d8945730402c3a691','sa8d158954b4c6b23d49f','sa98d5b53ce0ff21fe9ae',
  'sa9d0acee7b1459202d41','saa27888af66f6ac57ba1','saa5f3a8b2b5ae408e316','saa973eea200694bf98a4',
  'sab1899da20cb1519842f','sab7d08c881d0f48cd986','sabe36b03f2e717f3c501','sad2984a8603f4785e7af',
  'sad59d86507f5ce7c11da','sae6e2a21c55511327de5','saeb8497ddb79b77a6eef','saecfc0cabf5f45a8ee01',
  'sb122efe66860ed3e64dc','sb182dab8f054382c9837','sb1a3bf84a1a4e5142427','sb30b95d164c5524e53fd',
  'sb369a70f8df41c94f0b4','sb38812e0f813e2c70d22','sb38973ddc5eb90d73459','sb44947671908ab25effa',
  'sb45e409d82d6a1c61b52','sb51a544ea69c4971c526','sb661276d86bbc4ab09a2','sb6bb28417a8761e76b0c',
  'sb726c863992faa5efe5f','sb80c87f52b62c5a82a13','sb82ce8c326051eaf6057','sb8bba049ab2142d7501b',
  'sb905f943db821b1875b7','sb9a930ae4c60bbdc9900','sb9b1ed2c143290a780ec','sb9bbd628e613a8618a5c',
  'sba8edc521fd54de79591','sbac2ed05643f28c83fc2','sbaeb1f873e066b4206ec','sbb1f39b1123dc378b75b',
  'sbb69862f98ffaec621b7','sbb8ca6f5ddb12df78c45','sbbbbc14baf9e1e41e846','sbbf10441c0c7b998e7ed',
  'sbc191c920dbcdf99aeac','sbd260edda78b09f47364','sbd8e6dd42b298079acd7','sbdd14b99926f548251b1',
  'sbdde103edd27e5d0a916','sbde45cfa4cc239c74f87','sbe71e93d787415509d24','sbe90e1a7a3d317ceef92',
  'sbf02fee26d41923c94a1','sbf1e20cf28f3999fb72f','sc028acf74c828d56e1d6','sc04f7c3ab0ddbfae2398',
  'sc052ae02b9e69a01349d','sc06a40881ddfb3697d09','sc117e845b02c342a1b7f','sc1ce22bb71cb7668848e',
  'sc260865f7246c49a9cf7','sc260a9bc50dd559b29c4','sc45d808468d28b25798a','sc54046f3aca2b2dfef2e',
  'sc5507cfdc34c4dda47b0','sc5a9bab697440d8945c3','sc5e0ab3014bb517bed1a','sc681fcd0e4cc9f99c68b',
  'sc6a70f92edb89f8dad1e','sc6cd348524980dacba3e','sc6dad4e27480d1b6ed8e','sc762fe8d63d937cdb55e',
  'sc825710bcf74ef4d407b','sc94b5637900b739678cc','sc99625d9bf3716cc92fa','sc9eff43fe8ad9d36ac3e',
  'sc9f6bd351c68c8060d9f','sca70ea7ba38c1db1684b','scc552800b89e6e19c313','sccc79fb30cf07c348510',
  'scdaf4a62160a05a1a33f','scfad1e4c7639d1096fcb','sd017e82515d1f974a5c2','sd06000cac35a4bde7f9f',
  'sd0feffc074671a19b80c','sd13a5519d4a232ed27ca','sd38d51289c1b241b9c46','sd3a7fa36f48c97972979',
  'sd3d1cd41ffcd5dd3f2b7','sd4653bdc521978169e97','sd504f78d55932fc6c675','sd537ea90079247236d84',
  'sd548313cf43853a29cba','sd593bd16c705b6b83d99','sd5aa819ae875160e9239','sd5f6680e445b9ecedf78',
  'sd6501e9f929d951ee0bb','sd7d0e11f77618acaf0ef','sd862dd8f0e46bcf469c1','sd89d2e1c5268dc76375d',
  'sd8dccc30981d17af6ea8','sd943237c72c8ddf35ee8','sd98804f4b487970f615d','sd9ba3fcc954d0e7f4bdf',
  'sda1845d0b3a3879b7a23','sda6cd2ee417f505e5799','sdb3213a197886044a058','sdc3a08b1b87af9157d77',
  'sdd3a1f88254c3a95026e','sdd91677f76370961412d','sde184ad31ddca520f30a','sdf7e613c82004795d19e',
  'sdf994d4647a2730d72bc','sdfc8d9a87be89055ef3e','sdff4b7ad2b31e1ff9995','se1150e77df4fa1560c52',
  'se17b9bd3971cc00a15a8','se20ad3d6d5fbc0646c4c','se24935cea101d0c32abe','se2c061d85389e66a6cd4',
  'se307a3bc6f44fe626d55','se36deb9f7bf95e32f7b6','se421159af158414c476c','se5e3071ab20d2b9bfed3',
  'se5efb75b1829d3e303e6','se697b92096607038cc07','se6e04a20969826f31545','se780de740584b74af027',
  'se79a60e0a712e528273c','se870506455339d80cd39','se9c454d269116e5d8f32','sea2fa359125c33e11db2',
  'sea53b3739fd003e1ca9f','seb20dc63c7f2874cdd7d','sec288b0a38cbfd95a37f','secdecf08e88c733ac3fb',
  'sed1a6106d29d3bf81226','sed338be317167eb0fee6','see20be988e4146bb7497','see2bd9dc1c598fcb4ebb',
  'see89b7b53ae53487830e','sf0d49384462ec53ad7ee','sf10e462b5a53c08b5a88','sf18551a0f7fae02416df',
  'sf1b71e2266b3ee73d333','sf220ddeb146f557af54e','sf29724f9d78a92277844','sf337e0c8cb110e1c62db',
  'sf441703d7154157287c5','sf47dc103c98a93ead86d','sf53e36937a23d8808f03','sf53f3b1f013fa76be03f',
  'sf5485fbca8e2cf45efbf','sf5722ed161fc0d206f5b','sf5888d25ad3f416315fb','sf69c728bcc7aa4634c78',
  'sf6b829c947232b42d6b9','sf6d9aa76f9be800b668e','sf7a68761b30b423d95e1','sf80d3fc8728034fcaf5f',
  'sf86ee65c2a7b0c41ec59','sf8f643529d2fa86d3b3f','sf9509a6e38ea7dee95bb','sf9b10b92511a6b5679a6',
  'sf9f98d0bf916d6ef81d9','sfa431f7d4b4fea192523','sfb420d6c9d1178ee9138','sfb5d86f9096e22d94782',
  'sfb7d1051a023c3bd186b','sfdebd5a11c47319c36be','sfe82cea77014d701f33a','sfeaf4515663c273152a1',
  'sfeb4c8b3de60e575472e','sfed1daa1ee17cd92a006','v01682881719cda85595ba7cb','v041940c6d1604ce67542b020',
  'v065e13f6b07614ba8e78120e','v0998d6c2da272f301f3446d1','v16c4dc32e9817518d0f2c653','v1f07fc4fedc4598cdd009582',
  'v1f921f87014d01c771f4712f','v27a95bcb5b9fa4ae5d6db2f0','v2a69de3c9c2ca7a5c5ea1530','v2ed4eda457ee857f39061d19',
  'v30ba84d79d78d9feb783f234','v3c5cc5e014868dd15bc42f74','v3e1a88c68d418cb65aaa815d','v479510ab45be2631010e7dfa',
  'v4889371df7e9b8afeea2528e','v54b6e2ea7bfe2c2506aab3a2','v56d274e54743d9737cb96071','v6062c74859ce60027baafbaa',
  'v66ae113daadc566484eb9f60','v6ae5f420114c49b20d835688','v6c938d53f6c55e7aad7d8761','v6d873d9659d166fc324b9b0d',
  'v72a7ae7e96d611db8369de80','v7468ce83631c04d5920cd6c2','v77f8fd93086206f4e4b954a5','v7875eb8a7e6d9441cbf9cbd3',
  'v79a1ccc03b45c49a51faa0b9','v7a368189649a1837c2d5f82a','v7b61783a2e3d24a44770d590','v7dac0492d816663190134e2d',
  'v84763a4a04832aac53f10538','v89ff2e3fa7d231c91765a494','v8b596cef9d0b18b05a72b2ea','v8e5708f56f51e8d6af0066e7',
  'v90b6bb017dfcdfbfc637c2a8','v92244af94bcc195a9504c4d2','v944f0de17b769281ba425b0c','v94f407c74cb4739e69f411e7',
  'v97ac2bfc2c95a743342ae8ad','v9af9a19ca98da3a5b1a6aff6','v9ce7136d45288fdf4e8d13eb','va2efedb2830e40fb10cf75f4',
  'va33281f33b0403e4ec87cee0','va9e444e9add7e214302d09fb','vabbf47eda667e491afebf353','vb519e3ef69bd127dc8110f85',
  'vb57e4a7b1ae790f5171c956e','vb9e65a220d2b72745eaf7ca6','vba1f03c21c53aaaa7f7eef2c','vc5fbcc4178204fe7a17a6c6b',
  'vc79ad38f697afccb3bcb1e96','vc85449e7ae18b9730487ce84','vccaf2fc8c87b0d622faaee87','vd19698a1e7e65153aa424e45',
  'vd67a12d399906b9ae8ab4820','vd6cfd70e1db709737a1d8418','vd6d5f74575e22b0db482101d','vda4173429a534fa3a83c3ce3',
  'vdd4436d0d90232fc42707611','ve304effc234df6a0a4859bc0','ve7bf33aac9e499ba34124049','vea2ec6dae1a6bb8b65f3b73b',
  'vf1b9bc477f90fa662a1e0070','vf6a53ba001fd633b76e6e3c9','vf83e7549c49aa096685f76ad',
]);

const volumeOnly=new Set([
 'v72a7ae7e96d611db8369de80',
 'cx100-055','cx100-063','cx100-064','cx100-071','cx100-072','cx100-098',
 'cx360-006','cx360-017','cx360-026','cx360-044','cx360-048','cx360-052',
 'cx360-053','cx360-056','cx360-059','cx360-060','cx360-062','cx360-075',
 'cx360-083','cx360-084','cx360-090','cx360-095','cx360-122','cx360-275'
]);
// These items test function words even though the format is not "particle".
// Keep verb uses such as 与 (欣赏、推举) and 之 (前往) separate.
const otherParticles=new Map([
 ['cx100-084','乃'],['cx360-003','遂'],['cx360-109','但'],['cx360-119','之'],
 ['cx360-166','但'],['cx360-193','且'],['cx360-194','虽'],['cx360-203','且'],
 ['cx360-073','安'],['cx360-247','安'],['cx360-102','惟'],
 ['cx360-230','因'],['cx360-277','辄']
]);
const targetFocus={'cx100-070':'俄而','cx100-002':'似','cx360-034':'相与','cx360-035':'寝',
 'cx100-005':'家君','cx100-009':'耳顺','cx100-021':'慢',
 'cx100-064':'寡','cx100-072':'谏','cx100-094':'忠'};
const highFrequency=new Set(['以','之','而','其','自','为','于']);
const frequentMeanings=new Set('去 及 至 但 念 绝 尝 乐 是 既 善 与 谓 说 骤 相与 复 皆 为 笃 顾 名 欲 悉 愠 过 堪 夺 徐'.split(' '));
// Some edited excerpts start later than the original textbook clause.
const sameAnchor={
 'cx100-070':'俄而=不久，一会儿','cx360-165':'承天寺[寻]张怀民',
 'cx360-171':'庐一百[许]里','cx360-173':'庐一百[许]里',
 'cx360-179':'仪岂不[诚]大丈夫','cx360-272':'则有[去]国怀乡'
};
const cache=new WeakMap();
export function practiceItem(q){
  if(cache.has(q))return cache.get(q);
  if(!selectedPractice.has(q.id))return null;
  const x=q.extra,pair=!x&&q.mode==='meaning';
  const points=[],contexts=[];
  function mark(line,term){
    const target='['+term+']';
    const fragment=line.split(/[，。！？；：、]/).find(t=>t.includes(target));
    if(!fragment)return;
    const [left,right]=fragment.split(target);
    const clean=s=>s.replace(/[^\u3400-\u9fff]/g,'');
    const a=clean(left).slice(-3),b=clean(right.split(/\s/)[0]).slice(0,3);
    points.push(a+target+b);
    contexts.push(clean(fragment.split(/\s/)[0]));
  }
  let word=otherParticles.get(q.id)||targetFocus[q.id]||q.w.term;
  if(x){
    const lines=x.quotes.map(([,line])=>line);
    if(x.kind==='error'||!lines.length){
      const target=x.choices[x.correct];
      lines.push(target);
      if(x.kind==='error')word=target.match(/\[([^\]]+)\]/)?.[1]||word;
    }
    for(const line of lines){
      for(const [,term] of line.matchAll(/\[([^\]]+)\]/g))mark(line,term);
    }
    if(x.kind==='infer'&&word.includes('、'))word=word.split('、').at(-1);
    if(sameAnchor[q.id])points.push(sameAnchor[q.id]);
  }else{
    for(const p of q.parts){
      const line=p.display||p.text;
      for(const [a,b] of p.spans)mark(line.slice(0,a)+'['+line.slice(a,b)+']'+line.slice(b),line.slice(a,b));
    }
  }
  if(word.includes('、'))word=word.split('、')[0];
  const particle=q.w.kind==='虚词'||otherParticles.has(q.id)||
    !x&&q.parts.some(p=>['乃','且','但','辄'].includes(p.w.term)&&p.semantic!=='是');
  const recall=q.mode==='short';
  if(!x&&q.mode==='single')points.push(word+'='+q.parts[0].semantic);
  const frequent=(particle?highFrequency:frequentMeanings).has(word);
  const feature={q,word,points,contexts,particle,recall,pair,frequent};
  cache.set(q,feature);
  return feature;
}

export function practiceCandidates(bank,f){
  return restorableCandidates(bank,f).filter(q=>selectedPractice.has(q.id)&&
    (f.work===''||!volumeOnly.has(q.id)));
}

// Parallel clauses covered by a combined question share one slot in
// that lesson. Rotate the direct glosses, usage and transfer formats.
const parallelClauses=new Map([
  ['s1df9ce0f0c7031111e34','丝竹案牍'],['s4be8ad4ad36646031d0d','丝竹案牍'],
  ['cx360-011','丝竹案牍'],['cx360-131','丝竹案牍'],
  ['s60b45395aae9d10c7ddc','富贵贫贱威武'],['s248106ca9a9b8cc53aba','富贵贫贱威武'],
  ['cx360-055','富贵贫贱威武'],['cx360-181','富贵贫贱威武'],
  ['sd6501e9f929d951ee0bb','心志筋骨'],['s5ae93d2368278d80be05','心志筋骨'],
  ['cx360-064','心志筋骨'],['cx360-065','心志筋骨']
]);
// Independent cap on particle questions, even in a short lesson.
const particleLimit=n=>n>20?2:1;
// Keep the lesson round short. Prefer direct meanings before comparisons
// and finish with a transfer question when one fits the same-word limits.
export function lessonLevel(last,bank){
  if(!last || last.answers.length!==10)return 'normal';
  let correct=0,total=0;
  last.answers.forEach((value,i)=>{
    if(value===-1)return;
    total++; if(bank.all.get(last.queue[i].id)?.answer===value)correct++;
  });
  return total<6?'normal':correct/total>=.8?'extend':correct/total<.6?'support':'normal';
}
export function lessonKind(q){
  const item=practiceItem(q);
  if(item.particle)return 'compare';
  if(q.extra?.kind==='infer')return 'transfer';
  if(item.recall||q.extra?.kind==='sense'||(!q.extra&&q.mode==='single'))return 'basic';
  return 'compare';
}
function lessonPriority(q,level,picked,short){
  const basic=level==='support'?7:level==='extend'?5:6;
  const transfers=level==='extend'?2:1;
  const i=picked.length,kind=lessonKind(q);
  const want=i<basic?'basic':i<10-transfers?'compare':'transfer';
  // If a type runs out, use another eligible question from this text.
  const gap=kind===want?0:kind==='transfer'?6500:kind==='basic'?2500:3500;
  const recall=practiceItem(q).recall;
  const target=level==='support'?1:2;
  // Begin on a contextual choice before asking for a typed answer.
  const pace=recall?(short>=2?11000:short>=target?3200:i===0?2400:i>=2+short*2?-250:50):0;
  return gap+pace;
}


export function mixedDraw(pool,count,{single=false,lesson=null,previous=[],progress={},rng=Math.random}={}){
  const n=lesson?10:single?20:count,seen=new Set(previous),recent=new Set(),anchors=new Set();
  const rest=[],attempts=new Map(),realWords=new Set();
  for(const q of pool){
    if(single&&volumeOnly.has(q.id))continue;
    const item=practiceItem(q);
    if(!item)continue;
    const {points,particle}=item;
    const word=single&&parallelClauses.get(q.id)||item.word;
    if(!particle)realWords.add(word);
    if(seen.has(q.id)){
      recent.add(word);
      points.forEach(pt=>anchors.add(pt));
    }
    const used=progress[q.id],times=used?.attempts||0;
    attempts.set(word,(attempts.get(word)||0)+times);
    rest.push({...item,word,base:(seen.has(q.id)?1000:0)+(times?50+Math.min(times,20)*3:0)
      +(used?.lastResult===false?-3:0)+(item.pair?3:0)+(q.extra?-2:0)
      +(item.frequent?-2:0)+rng()*7});
  }
  for(const v of rest){
    const times=attempts.get(v.word);
    if(recent.has(v.word))v.base+=350;
    if(v.points.some(pt=>anchors.has(pt)))v.base+=recent.has(v.word)?12:120;
    if(times)v.base+=90+Math.min(times,20)*3;
  }
  const picked=[],words=new Set(),points=new Set(),contexts=new Set(),modesUsed=new Map();
  let virtual=0,short=0;
  while(picked.length<n){
    const i=picked.length,wantParticle=virtual<particleLimit(n)&&i>=5+virtual*15;
    let best=Infinity,at=-1;
    for(let j=0;j<rest.length;j++){
      const {q,word,particle,recall,points:keys,contexts:lines,base}=rest[j];
      if(words.has(word)||particle&&virtual>=particleLimit(n))continue;
      if(keys.some(k=>points.has(k)))continue;
      // Leave the one slot for an independent word when a short lesson
      // would otherwise lose a lexical question.
      const conflict=single&&particle&&realWords.size<n&&realWords.has(word);
      const repeat=lines.some(k=>contexts.has(k));
      const cost=base+(lesson?lessonPriority(q,lesson,picked,short):0)+(conflict?4000:0)+(particle!==wantParticle?17:0)+(repeat?13:0)
        +(modesUsed.get(q.mode)||0)*(q.mode==='single'?0.8:1.6)
        +(i&&picked[i-1].mode===q.mode?5:0)+(recall?(short*5<=i?-13:7):0);
      if(cost<best){best=cost;at=j}
    }
    if(at<0)break;
    const v=rest.splice(at,1)[0];
    words.add(v.word);
    v.points.forEach(pt=>points.add(pt));
    v.contexts.forEach(line=>contexts.add(line));
    picked.push(v.q);
    modesUsed.set(v.q.mode,(modesUsed.get(v.q.mode)||0)+1);
    if(v.particle)virtual++;
    if(v.recall)short++;
  }
  return picked;
}
