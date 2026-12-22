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
  const allowed = review ? null : new Set(mixed?practiceCandidates(bank,f):candidates(bank, f));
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
export function practiceCandidates(bank,f){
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
// Archived IDs remain readable by saved rounds, reviews and the score history.
// Only new voluntary queues apply the following filters.
const volumeOnly=new Set([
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
 ['cx360-073','安'],['cx360-247','安'],['cx360-102','惟']
]);
const errorFocus={'cx100-005':'家君','cx100-009':'耳顺','cx100-021':'慢',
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
  // Retire four-way permutations and the generic 可 / 若 same-sense templates.
  const x=q.extra,pair=!x&&q.mode==='meaning';
  if(q.form==='groups'||q.form==='odd'||q.reviewOnly||
    pair&&q.answer===1&&['可','若'].includes(q.w.term)||
    !x&&q.w.term==='白'&&q.parts.some(p=>p.semantic==='白色'))return null;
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
  let word=otherParticles.get(q.id)||errorFocus[q.id]||q.w.term;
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
  const particle=q.w.kind==='虚词'||otherParticles.has(q.id)||
    !x&&q.parts.some(p=>['乃','且','但','辄'].includes(p.w.term)&&p.semantic!=='是');
  const recall=q.mode==='short';
  if(!x&&q.mode==='single')points.push(word+'='+q.parts[0].semantic);
  const frequent=(particle?highFrequency:frequentMeanings).has(word);
  const feature={q,word,points,contexts,particle,recall,pair,frequent};
  cache.set(q,feature);
  return feature;
}
// 22 of 194 tagged questions exclusively tested particles. Rounding
// down sets ceilings of 1, 2 and 3 for 10, 20 and 30 questions.
const particleLimit=n=>Math.floor(n*22/194);
export function mixedDraw(pool,count,{single=false,previous=[],progress={},rng=Math.random}={}){
  const n=single?20:count,seen=new Set(previous),recent=new Set(),rest=[];
  for(const q of pool){
    if(single&&volumeOnly.has(q.id))continue;
    const item=practiceItem(q);
    if(!item)continue;
    if(seen.has(q.id))for(const key of item.points)recent.add(key);
    const used=progress[q.id];
    rest.push({...item,base:(seen.has(q.id)?100:0)+(used?.attempts?36+Math.min(used.attempts,8):0)
      +(used?.lastResult===false?-3:0)+(item.pair?4:0)+(q.extra?-2:0)
      +(item.frequent?-2:0)+rng()*7});
  }
  for(const v of rest)if(v.points.some(pt=>recent.has(pt)))v.base+=12;
  const initial=pickPractice(rest.slice(),n);
  if(!single||initial.length===n)return initial;

  // A particle and a lexical reading can compete for the same word. A
  // comparison may also consume two independently testable excerpts.
  const realWords=new Set(rest.filter(v=>!v.particle).map(v=>v.word));
  const demand=new Map();
  for(const v of rest)for(const key of v.points)demand.set(key,(demand.get(key)||0)+1);
  const avoidCollision=v=>{
    const conflicts=v.points.filter(key=>demand.get(key)>1).length;
    return (v.particle&&realWords.has(v.word))||conflicts>1||(v.pair&&conflicts)?200:0;
  };
  const retry=pickPractice(rest.map(v=>({...v,base:v.base+avoidCollision(v)})),n);
  const best=retry.length>initial.length?retry:initial;
  if(best.length===n)return best;
  const alternate=pickPractice(rest.map(v=>({...v,base:v.base/100+avoidCollision(v)+
    (v.pair?1:0)+10*v.points.reduce((sum,key)=>sum+demand.get(key)-1,0)})),n);
  return alternate.length>best.length?alternate:best;
}
function pickPractice(rest,n){
  const picked=[],words=new Map(),twice=new Set(),points=new Set(),contexts=new Set(),modesUsed=new Map();
  let virtual=0,short=0;
  while(picked.length<n){
    const i=picked.length,wantParticle=virtual<Math.floor((i+5)/10);
    let best=Infinity,at=-1;
    for(let j=0;j<rest.length;j++){
      const {q,word,particle,recall,points:keys,contexts:lines,base}=rest[j];
      const first=words.get(word);
      if(particle&&virtual>=particleLimit(n)||recall&&short>=Math.ceil(n/5))continue;
      if(first&&(particle||first.particle||twice.has(word)||
          q.mode===first.q.mode&&(q.mode!=='single'||q.extra||first.q.extra)))continue;
      if(keys.some(k=>points.has(k)))continue;
      const repeat=lines.some(k=>contexts.has(k));
      const cost=base+(particle!==wantParticle?9:0)+(repeat?13:0)+(first?22:0)
        +(modesUsed.get(q.mode)||0)*(q.mode==='single'?0.8:1.6)
        +(i&&picked[i-1].q.mode===q.mode?5:0)+(recall&&short*5<=i?-6:0);
      if(cost<best){best=cost;at=j}
    }
    if(at<0)break;
    const v=rest.splice(at,1)[0];
    if(words.has(v.word))twice.add(v.word);
    words.set(v.word,v);
    v.points.forEach(pt=>points.add(pt));
    v.contexts.forEach(line=>contexts.add(line));
    picked.push(v);
    modesUsed.set(v.q.mode,(modesUsed.get(v.q.mode)||0)+1);
    if(v.particle)virtual++;
    if(v.recall)short++;
  }
  while(virtual>particleLimit(picked.length)){
    picked.splice(picked.map(v=>v.particle).lastIndexOf(true),1);
    virtual--;
  }
  // If a new context for a word is useful, ask for recall before showing choices.
  for(let i=0;i<picked.length;i++){
    if(!picked[i].recall)continue;
    const j=picked.findIndex(v=>v.word===picked[i].word);
    if(j<i)[picked[j],picked[i]]=[picked[i],picked[j]];
  }
  return picked.map(v=>v.q);
}
