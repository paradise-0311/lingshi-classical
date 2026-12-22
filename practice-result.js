// The independent quiz, lesson dialog and older reader sessions share one result sheet.
// Rendering never advances an attempt. Replays and storage belong to the caller.
function element(tag,style,text){
  const node=document.createElement(tag);
  if(style)node.className=style;
  if(text!==undefined)node.textContent=text;
  return node;
}
export function imprint(clear,corrected=false){
  const stamp=element('div',corrected?'imprint corrected':'imprint');
  stamp.setAttribute('aria-hidden','true');
  stamp.append(element('span','seal',corrected?'精益求精':clear?'一气呵成':'温故知新'),element('span','ink-flecks'));
  return stamp;
}
export function resultSheet({review,pending,lesson=false,items,render,selected,changed}){
  const clear=!items.length,corrected=clear&&review&&!pending;
  const report=element('section','term-result seven-result landing practice-result'+(lesson?' lesson-result':''));
  const sheet=element('div','endpaper '+(clear?'scroll':'paired'));
  const art=element('div','title-art'), body=element('div','end-body');
  const scope=lesson?'本篇':'本轮';
  const title=corrected?'错题已订正':clear&&!pending?scope+'全对':review?'重练完成':scope+'练习完成';
  art.append(element('h1','',title),imprint(clear&&!pending,corrected));
  const actions=element('div','finish-actions'),row=element('div','finish-line'),links=element('div','result-links');
  if(!clear){
    const list=element('div','mistakes compare'),active=element('div');
    const words=items.map(x=>x.word),tabs=[];
    const simple=words.length<=3&&new Set(words).size===words.length&&words.every(w=>w.length<=2);
    let select;
    function showOne(i){
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      if(select)select.selectedIndex=i;
      active.replaceChildren(render(items[i].question,words.length===1));
      changed?.(items[i].question);
    }
    active.setAttribute('aria-live','polite');
    if(words.length>1){
      const switches=element('div','word-switch');
      if(simple){
        words.forEach((word,i)=>{
          const b=element('button','word-toggle');
          b.type='button';b.onclick=()=>showOne(i);
          b.append(element('b','',word));tabs.push(b);switches.append(b);
        });
      }else{
        select=element('select','choose-word');
        select.setAttribute('aria-label','选择本轮错题');
        items.forEach(({word,excerpt},i)=>{
          select.add(new Option((i+1)+'　'+word+' · '+excerpt.slice(0,20),i));
        });
        select.onchange=()=>showOne(select.selectedIndex);
        switches.append(select);
      }
      list.append(switches);
    }
    list.append(active);body.append(list);
    showOne(Math.max(0,items.findIndex(x=>x.question.id===selected)));
  }
  actions.append(row,links);
  body.append(actions);sheet.append(art,body);report.append(sheet);
  return {report,row,links};
}

// The main link jumps to the selected mistake. The menu also keeps the other
// locatable words available, including correctly answered questions.
export function originalLinks(target,rows,selected,jump){
  target.replaceChildren();
  const choices=rows.filter(x=>x.at);
  const current=choices.find(x=>x.id===selected);
  if(!choices.length)return;
  const group=element('div','lesson-locations');
  if(current){
    const direct=element('button','link drill-link','回原句');
    direct.type='button';direct.onclick=()=>jump(current);
    group.append(direct);
  }
  if(!current||choices.length>1){
    const wrap=element('label','location-menu'+(current?' additional':''));
    if(!current)wrap.append(element('span','','回原句'));
    const pick=element('select','location-choices');
    pick.setAttribute('aria-label',current?'选择其他原句':'回原句');
    const first=new Option('选择原句','');
    first.disabled=true;pick.add(first);
    choices.forEach((item,i)=>pick.add(new Option(item.label,i)));
    pick.selectedIndex=0;
    pick.onchange=()=>{
      if(!pick.value)return;
      const item=choices[Number(pick.value)];
      pick.selectedIndex=0;
      jump(item);
    };
    wrap.append(pick);group.append(wrap);
  }
  target.append(group);
}
