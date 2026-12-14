// Dictionary presentation only. The quiz and its stored sense indices use the untouched index.
// Reviewed dictionary-only senses without a textbook example.
export const supplement = Object.freeze({"c0a654703b871": "认为……仁义", "c372374329fdf": "丢失", "cff041f4c4222": "相距", "c74175d7d8e17": "买", "c05a7b3d84ddf": "如同、像", "c8b9c8d0ee1ab": "到访、游览", "cf78f1da2992f": "缺少", "ff00691d7e8d2": "表并列", "c5e59047d7c34": "认为……奇异", "c0073b775cc88": "侍奉", "cfcd3de6aa655": "适宜、合适", "cd65709ce9378": "不久，随后", "ca82e27cec95d": "穿", "c56ad00d80b0f": "逃跑", "f58bdea142ffa": "表转折"});
const check = value => { if (!value) throw new Error('词条校验未通过'); };

export function wordView(w) {
  if (!w.phrases?.length) return w;
  const p = w.phrases;
  return {...w, baseLength:w.labels.length,
    labels:[...w.labels,...p.map(a=>a.term+' · '+a.name)],
    readings:[...w.readings,...p.map(a=>a.reading)],
    pos:[...w.pos,...p.map(a=>a.pos)],
    keywords:[...w.keywords,...p.map(a=>[a.term,a.name,...(a.special?[a.special]:[])])]};
}
export function phraseAt(w,i) {
  return w.phrases?.[i-w.baseLength];
}
export function catalogueRefs(work, order) {
  // Use transient positions for phrase headings. Never add them to ordinary sense arrays.
  const first = {...order.first};
  for (const [id,map] of Object.entries(order.phraseFirst || {})) {
    const word = work.get(id);
    first[id] = {...first[id]};
    word.phrases.forEach((p,j) => { if (Object.hasOwn(map,p.key)) first[id][word.baseLength+j]=map[p.key]; });
  }
  return first;
}
export function viewMatches(line,byId) {
  const result = {...line.matches};
  for(const [id,keys] of Object.entries(line.phraseMatches||{})){
    const w=byId.get(id);
    result[id]=[...(result[id]||[]),...keys.map(k=>{
      const j=w.phrases.findIndex(x=>x.key===k);
      check(j>=0);
      return w.baseLength+j;
    })];
  }
  return result;
}
export function detailView(w, d, works) {
  const examples=d.examples.slice(), examExamples=[...(d.examExamples||[])], senses=d.senses.slice();
  check((w.phrases?.length||0)===(d.phrases?.length||0));
  for(const p of d.phrases||[]) {
    const i=senses.length;
    check(phraseAt(w,i)?.key===p.key && p.term && p.parentSense<w.baseLength);
    senses.push({...p,name:p.term+' · '+p.name});
    for(const e of p.examples){
      check(works[e.work]?.lines[e.line]?.text===e.sentence);
      const found=examples.find(x=>x.work===e.work && x.sentence===e.sentence);
      const link={sense:i,targetSpans:e.targetSpans,gloss:p.name};
      if(found)found.links.push(link);
      else examples.push({work:e.work,sentence:e.sentence,links:[link]});
    }
    for(const x of p.examExamples||[])examExamples.push({...x,sense:i});
  }
  for(const e of examExamples) {
    check(Number.isInteger(e.sense) && e.sense>=0 && e.sense<senses.length && e.gloss && e.sentence && e.targetSpans.length);
    let last=0;
    for(const [a,b]of e.targetSpans){
      check(Number.isInteger(a)&&Number.isInteger(b)&&a>=last&&a<b&&b<=e.sentence.length &&
        e.sentence.slice(a,b)===(phraseAt(w,e.sense)?.term||w.term));
      last=b;
    }
  }
  return {...d,senses,examples,examExamples};
}

