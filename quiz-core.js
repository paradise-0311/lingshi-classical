export const modes = {single: '看句辨义', meaning: '一词多义', usage: '虚词辨析'};
export const defaults = {mode: 'single', kind: '混合', book: '', work: '', count: 10};
export const storageKey = 'lingshi.classical.quiz.v3';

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

export function makeBank(data, index, texts) {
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
    add({id: 's' + id, mode: 'single', w, parts: [p], options: ids,
      choiceLabels, answer: answerId, reason, prompt: prompt || '', explanation: explanation || '', ...examFields});
    return p;
  });
  for (const [i, j] of data.pairs) {
    check(Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < parts.length && j < parts.length);
    const a = parts[i], b = parts[j];
    if (!a || !b) { skippedPairs++; continue; }
    const usage = a.w.kind === '虚词';
    check(a.w === b.w && a.text !== b.text &&
      (usage ? a.w.id.startsWith('f') : a.work !== b.work && a.w.labels.length >= 2));
    const exam = examSenses.has(a.w.id), er = a.w.term === '而';
    const multiple = a.spans.length + b.spans.length > 2;
    const prompt = exam
      ? '两句中' + (multiple ? '全部' : '') + '高亮的“' + a.w.term + '”用法相同吗？'
      : er ? '两句中高亮的“而”连接前后意思的方式相同吗？每句看全部高亮处。'
      : a.spans.length + b.spans.length > 2 ? '比较两句中全部高亮的“' + a.w.term + '”，意思是否相同？' : '';
    const choiceLabels = exam ? {1: '用法相同', 0: '用法不同'} : er ? {1: '关系相同', 0: '关系不同'} : usage
      ? {1: '意义相同', 0: '意义不同'}
      : {1: '意思相同', 0: '意思不同'};
    add({id: 'p' + [a.id, b.id].sort().join(''), mode: usage ? 'usage' : 'meaning',
      w: a.w, parts: [a, b], options: [1, 0], choiceLabels,
      prompt, answer: exam ? sameExamUsage(a, b) : Number(a.semantic === b.semantic)});
  }
  return {all, works, version: data.version, isolated, skippedPairs};
}

export function candidates(bank, settings) {
  const {mode, kind, book, work} = settings;
  return [...bank.all.values()].filter(q => q.mode === mode &&
    (mode !== 'single' || kind === '混合' || kind === q.w.kind) &&
    q.parts.every(p => (!book || bank.works[p.work].book === book) &&
      (mode === 'meaning' || work === '' || String(p.work) === work)));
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
  return order.some(q => q.parts.length === 2) ? fillMatching(order, limit) : picks;
}

// These are current states of distinct questions. Attempts have no per-word log.
export function progress(record, bank) {
  const kinds = new Map(), training = new Map(), words = new Map();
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
      bucket(words, q.w.term, q, group === 'wrong');
    }
  }
  const sorted = [...words.values()].sort((a, b) => b.wrong.length - a.wrong.length ||
    a.key.localeCompare(b.key, 'zh-CN'));
  return {kinds, training, words: sorted};
}

export function fresh(version) {
  return {schema: 2, version, completed: 0, answered: 0, correct: 0, last: 0,
    wrong: [], mastered: [], settings: {...defaults}, round: null};
}

export function begin(record, picks, review = false, random = Math.random) {
  check(!record.round && picks.length && picks.length <= 30);
  record.round = {review, index: 0, answers: [],
    queue: picks.map(q => ({id: q.id, order: shuffle(q.options, random)}))};
}

export function answer(record, q, value, now = Date.now()) {
  const r = record.round;
  check(r.queue[r.index].id === q.id && r.answers.length === r.index);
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
  const reviewed = ['07cbb773a72f86e477cd', 'a30de2fac167df484d0b'].includes(s.version);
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
  check(Object.hasOwn(modes, f.mode) && ['混合','实词','虚词'].includes(f.kind) &&
    [10,20,30].includes(f.count) && (f.book === '' || bank.works.some(w => w.book === f.book)) &&
    (f.work === '' || bank.works.some((w, i) => String(i) === f.work && (!f.book || w.book === f.book))));
  if (!s.round) { check(s.round === null); return s; }
  const {queue, index, answers, review} = s.round;
  exactKeys(s.round, {queue, index, answers, review});
  check(Array.isArray(queue) && queue.length > 0 && queue.length <= f.count &&
    Number.isInteger(index) && index >= 0 && index < queue.length &&
    Array.isArray(answers) && [index, index + 1].includes(answers.length) && answers.length <= s.answered &&
    typeof review === 'boolean');
  const used = new Set(), allowed = review ? null : new Set(candidates(bank, f));
  const wrong = new Set(s.wrong), mastered = new Set(s.mastered);
  queue.forEach(({id, order}, i) => {
    exactKeys(queue[i], {id, order});
    const q = bank.all.get(id);
    check(q && Array.isArray(order) && order.length === q.options.length &&
      new Set(order).size === order.length && order.every(v => q.options.includes(v)));
    check(review ? i < answers.length || wrong.has(id) : allowed.has(q));
    for (const p of q.parts) { check(!used.has(p.text)); used.add(p.text); }
    if (i < answers.length) {
      check(order.includes(answers[i]));
      check((answers[i] === q.answer ? mastered : wrong).has(id));
    }
  });
  return s;
}
