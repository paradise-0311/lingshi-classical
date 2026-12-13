export const modes = {single: '看句辨义', meaning: '一词多义', usage: '虚词用法辨析'};
export const defaults = {mode: 'single', kind: '混合', book: '', work: '', count: 10};
export const storageKey = 'lingshi.classical.quiz.v1';

export function check(ok) {
  if (!ok) throw new Error('自测数据不一致');
}

export function makeBank(data, index, texts) {
  check(data.schema === 1 && data.version === index.version && index.version === texts.version);
  const words = new Map(index.words.map(w => [w.id, w]));
  const works = texts.works;
  const all = new Map();
  function add(q) {
    check(!all.has(q.id));
    all.set(q.id, q);
  }
  const parts = data.items.map(({id, word, work, line, sense, spans, options}) => {
    const w = words.get(word);
    const source = works[work].lines[line];
    check(source.matches[word].includes(sense) && w.labels[sense] && spans.length &&
      spans.every(([a, b]) => source.text.slice(a, b) === w.term));
    check(!options.length || (options.length >= 2 && options.includes(sense) &&
      options.every(n => w.labels[n]) && new Set(options.map(n => w.labels[n])).size === options.length));
    const p = {id, w, work, text: source.text, sense, spans};
    add({id: 's' + id, mode: 'single', w, parts: [p], options, answer: options.length ? sense : 1});
    return p;
  });
  for (const [i, j] of data.pairs) {
    const a = parts[i], b = parts[j];
    const usage = a.w.kind === '虚词';
    check(a.w === b.w && a.text !== b.text &&
      (usage ? a.w.id.startsWith('f') : a.work !== b.work && a.w.labels.length >= 2));
    add({id: 'p' + [a.id, b.id].sort().join(''), mode: usage ? 'usage' : 'meaning',
      w: a.w, parts: [a, b], options: [1, 0], answer: Number(a.sense === b.sense)});
  }
  return {all, works, version: data.version};
}

export function candidates(bank, settings) {
  const {mode, kind, book, work} = settings;
  return [...bank.all.values()].filter(q => q.mode === mode &&
    (mode !== 'single' || kind === '混合' || kind === q.w.kind) &&
    q.parts.every(p => (!book || bank.works[p.work].book === book) &&
      (work === '' || String(p.work) === work)));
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

// Only needed if a greedy draw falls short. Vertices are original sentences.
// A flashcard or single choice connects to its own spare vertex. Edmonds'
// augmenting paths find disjoint pairs even when a scope has odd cycles.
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

export function fresh(version) {
  return {schema: 1, version, completed: 0, answered: 0, correct: 0, known: 0, unsure: 0,
    last: 0, wrong: [], mastered: [], settings: {...defaults}, round: null};
}

export function begin(record, picks, review = false, random = Math.random) {
  check(!record.round && picks.length && picks.length <= 30);
  record.round = {review, index: 0, revealed: false, answers: [],
    queue: picks.map(q => ({id: q.id, order: shuffle(q.options, random)}))};
}

export function answer(record, q, value, now = Date.now()) {
  const r = record.round;
  check(r.queue[r.index].id === q.id && r.answers.length === r.index);
  const card = !q.options.length;
  check(card ? r.revealed && [0, 1].includes(value) : q.options.includes(value));
  r.answers.push(value);
  record.answered++;
  record.last = now;
  const success = q.answer === value;
  if (card) record[success ? 'known' : 'unsure']++;
  else if (success) record.correct++;
  record.wrong = record.wrong.filter(id => id !== q.id);
  record.mastered = record.mastered.filter(id => id !== q.id);
  record[success ? 'mastered' : 'wrong'].push(q.id);
  if (r.answers.length === r.queue.length) record.completed++;
}

export function next(record) {
  const r = record.round;
  check(r.answers.length === r.index + 1);
  if (r.answers.length === r.queue.length) record.round = null;
  else { r.index++; r.revealed = false; }
}

function exactKeys(obj, template) {
  check(Object.keys(obj).sort().join('|') === Object.keys(template).sort().join('|'));
}

export function restore(raw, bank) {
  const s = JSON.parse(raw);
  exactKeys(s, fresh(bank.version));
  check(s.schema === 1 && s.version === bank.version);
  for (const k of ['completed','answered','correct','known','unsure','last']) {
    check(Number.isSafeInteger(s[k]) && s[k] >= 0);
  }
  check(s.completed <= s.answered && s.correct + s.known + s.unsure <= s.answered &&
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
  const {queue, index, answers, revealed, review} = s.round;
  exactKeys(s.round, {queue, index, answers, revealed, review});
  check(Array.isArray(queue) && queue.length > 0 && queue.length <= f.count &&
    Number.isInteger(index) && index >= 0 && index < queue.length &&
    Array.isArray(answers) && [index, index + 1].includes(answers.length) && answers.length <= s.answered &&
    typeof revealed === 'boolean' && typeof review === 'boolean');
  const used = new Set(), allowed = review ? null : new Set(candidates(bank, f));
  const wrong = new Set(s.wrong), mastered = new Set(s.mastered);
  queue.forEach(({id, order}, i) => {
    exactKeys(queue[i], {id, order});
    const q = bank.all.get(id);
    check(q && Array.isArray(order) && order.length === q.options.length &&
      new Set(order).size === order.length && order.every(v => q.options.includes(v)));
    check(review ? i < answers.length || wrong.has(id) : allowed.has(q));
    for (const p of q.parts) { check(!used.has(p.text)); used.add(p.text); }
    if (i === index) check(q.options.length ? !revealed : answers.length === index || revealed);
    if (i < answers.length) {
      check((order.length ? order : [0, 1]).includes(answers[i]));
      check((answers[i] === q.answer ? mastered : wrong).has(id));
    }
  });
  return s;
}
