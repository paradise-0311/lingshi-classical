import {shuffle} from './quiz-core.js?v=f25f594c7df1';
import {eligible} from './growth.js?v=b1dba9cfbaeb';

// Deliberately limited to concrete, familiar senses in short, self-contained
// examples. The bank supplies the reviewed options, explanations and IDs.
const starters = {
  七上:['惧 屠惧，投以骨。','惭 友人惭，下车引之。','从 一狼得骨止，一狼仍从。','顾 元方入门不顾。','甚 途中两狼，缀行甚远。'],
  七下:['学 蒙乃始就学。','独 晋陶渊明独爱菊。','名 山不在高，有仙则名。','吾 斯是陋室，惟吾德馨。','辞 蒙辞以军中多务。'],
  八上:['去 成礼而去。','皆 既出军门，群臣皆惊。','俱 风烟俱净，天山共色。','若 急湍甚箭，猛浪若奔。','徐 于是天子乃按辔徐行。'],
  八下:['去 停数日，辞去。','舍 便舍船，从口入。','启 启窗而观，雕栏相望焉。','闻 阡陌交通，鸡犬相闻。','缘 缘溪行，忘路之远近。'],
  九上:['皆 环滁皆山也。','故 既克，公问其故。','吾 微斯人，吾谁与归？','善 王曰：“善。”','自 太守自谓也。'],
  九下:['余 余幼时即嗜学。','嗜 余幼时即嗜学。','慕 既加冠，益慕圣贤之道。','若 盖余之勤且艰若此。','毕 录毕，走送之，不敢稍逾约。']
};

export function starterPool(bank,task) {
  const book=task.books.at(-1), lines=starters[book] || [];
  return [...bank.all.values()].filter(q=>{
    const p=q.parts[0];
    return q.mode==='single' && !q.form && !q.prompt && !p.lead && p.spans.length===1 &&
      q.options.length===3 && q.options.every(k=>q.choiceLabels[k].length<=10) &&
      bank.works[p.work].book===book && lines.includes(q.w.term+' '+p.text) &&
      eligible(bank,q,task.books);
  });
}

// Only called while creating a new profile, before its first task is saved.
// Prefer reordering, otherwise replace a single question without reusing a line.
export function startSimple(task,bank,random=Math.random) {
  if (!task || task.status!=='ready' || task.completedIds.length || task.revisitIds?.length) return;
  const ids=task.questionIds, orders=task.orders, planned=ids.map(id=>bank.all.get(id));
  const pool=starterPool(bank,task);
  let index=planned.findIndex(q=>pool.includes(q));
  if (index<0) {
    const used=new Map();
    planned.forEach((q,i)=>q.parts.forEach(p=>used.set(p.text,i)));
    const single=planned.findIndex(q=>q.mode==='single'&&q.w.kind==='实词'&&!q.transfer);
    for(const q of shuffle(pool,random)){
      const at=used.get(q.parts[0].text) ?? single;
      if(at<0 || planned[at].mode!=='single' || planned[at].w.kind!=='实词') continue;
      ids[at]=q.id;
      orders[at]=shuffle(q.options,random);
      index=at;
      break;
    }
  }
  if(index<0){
    // Very small pools may use every introductory line in a comparison.
    // Exchange that comparison for its own approved single, never another line.
    let q=pool[0];
    if(!q)return;
    index=planned.findIndex(x=>x.parts.some(p=>p.text===q.parts[0].text));
    if(index<0 || planned[index].w.kind!=='实词'){
      const other=pool.find(x=>!planned.some(y=>y.parts.some(p=>p.text===x.parts[0].text)));
      if(!other)return;
      q=other; index=planned.findIndex(x=>x.w.kind==='实词');
      if(index<0)return;
    }
    task.distribution[planned[index].mode]--;
    task.distribution.single++;
    ids[index]=q.id;
    orders[index]=shuffle(q.options,random);
  }
  if(index>0){
    ids.unshift(ids.splice(index,1)[0]);
    orders.unshift(orders.splice(index,1)[0]);
  }
}
