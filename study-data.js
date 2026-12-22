// All modules share the same checked bytes. Separate calls may share a
// transfer, never a mutable archive. The optional IDB cache is hash keyed.
import {hashes,titles,coreHash} from './study-hashes.js?v=ddf76c0c4041';
import {fetchMaterial} from './material-request.js?v=b36f96e28809';

export function within(promise,ms,abort){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>{reject(Error('timeout'));abort?.()},ms);
  })]).finally(()=>clearTimeout(timer));
}
const pending=new Map();
async function request(name,hash){
  if(!hash)throw Error('unknown data');
  const path='data/study/'+name+'.json';
  const file=name==='core'?'core':name.startsWith('lesson')?'drill':'notes';
  const start=performance.now();
  for(let attempt=1;attempt<=2;attempt++){
    let reason='network';
    const controller=new AbortController();
    const read=async()=>{
      const cached=attempt===1&&await window.czResources?.read(path,hash);
      let bytes=cached;
      if(!bytes&&file==='core'){
        const result=await fetchMaterial('study/core',attempt===2,hash.slice(0,12),controller);
        if(!result.bytes){reason=result.reason;throw Error(reason)}
        bytes=result.bytes;
      }else if(!bytes){
        const r=await fetch(path+'?v='+hash.slice(0,12),{credentials:'omit',redirect:'error',
          mode:'same-origin',cache:attempt===1?'force-cache':'reload',signal:controller.signal,
          priority:file==='notes'?'low':'high'});
        if(!r.ok){reason='http';throw Error(reason)}
        bytes=await r.arrayBuffer();
      }
      reason='crypto';
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      reason='integrity';
      if([...digest].map(b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error(reason);
      reason='parse';
      const parsed=JSON.parse(new TextDecoder().decode(bytes));
      if(!cached&&!controller.signal.aborted)window.czResources?.remember(path,hash,bytes);
      return parsed;
    };
    const info=()=>({file,attempt,reason,stage:'materials',elapsed:performance.now()-start});
    try{
      const result=await within(read(),file==='core'?(attempt===1?31000:21000):6500,()=>controller.abort());
      if(attempt===2)window.czStudy?.('material_recovered',{...info(),reason:undefined});
      return result;
    }catch(error){
      if(error.message==='timeout')reason='timeout';
      controller.abort();
      if(attempt===2){error.material=info();throw error}
      window.czStudy?.('material_retry',info());
      await new Promise(resolve=>setTimeout(resolve,240));
    }
  }
}
export function studyData(name){
  if(!pending.has(name)){
    const early=window.czStudyCore;
    if(name==='core'&&early&&early.hash===hashes.core){
      delete window.czStudyCore;
      pending.set(name,early.promise);
    }else pending.set(name,request(name,hashes[name]));
    const task=pending.get(name);
    task.catch(()=>{if(pending.get(name)===task)pending.delete(name)});
  }
  return pending.get(name);
}
export function warmCore(){
  if(window.czStudyCore)return;
  const promise=request('core',coreHash);
  promise.catch(()=>{});
  window.czStudyCore={hash:coreHash,promise};
}
export function lessonName(title){
  const i=titles.indexOf(title);
  if(i<0)throw Error('unknown lesson');
  return 'lesson'+i;
}
export function unpack(data){
  const {works,books,vocab,frags,rows,missed,version,content,isolated,skippedPairs}=data;
  const parts=[],legacyLines=new Map(),all=new Map(),transfers=[],questions=[];
  for(const [id,w,work,text,sense,spans,semantic,display,lead,phrase,examUsageKey,examClue,source,anchor] of frags){
    const p={w:vocab[w],work,text};
    if(id!=null){p.id=id;legacyLines.set(id,text)}
    if(sense!=null)p.sense=sense;
    if(spans!=null)p.spans=spans;
    if(semantic!=null)p.semantic=semantic;
    if(display!=null)p.display=display;
    if(lead!=null)p.lead=lead;
    if(phrase!=null)p.phrase=phrase;
    if(examUsageKey!=null)p.examUsageKey=examUsageKey;
    if(examClue!=null)p.examClue=examClue;
    if(source!=null)p.source=source;
    if(anchor!=null)p.anchor=parts[anchor];
    parts.push(p);
  }
  for(const [id,text] of missed)if(text==null)legacyLines.delete(id);else legacyLines.set(id,text);
  const map=i=>parts[i];
  for(const [id,mode,w,ps,options,answer,choices,form,focus,reviewOnly,different,prompt,examUsageKey,transfer,root,previous,extra,reason] of rows){
    const q={id,mode,w:vocab[w],parts:ps.map(map),options,answer,
      choiceLabels:extra?(extra.choices||[extra.reference,'']):choices};
    if(form!=null)q.form=form;
    if(focus!=null)q.focus=focus;
    if(reviewOnly!=null)q.reviewOnly=reviewOnly;
    if(different!=null)q.different=different;
    if(prompt!=null)q.prompt=prompt;
    if(examUsageKey!=null)q.examUsageKey=examUsageKey;
    if(transfer!=null){q.transfer=transfer;q.root=root;transfers.push(q)}
    if(previous)q.previousParts=previous.map(map);
    if(extra)q.extra=extra;
    if(reason!=null)q.reason=reason;
    all.set(id,q);questions.push(q);
  }
  const notes=new Map(),loaded=new Set();
  function bookNotes(book){
    if(!notes.has(book)){
      const request=studyData('notes'+books.indexOf(book)).then(data=>{
        for(const [i,reason,explanation] of data.p){
          if(reason!==null)parts[i].reason=reason;
          if(explanation!==null)parts[i].explanation=explanation;
        }
        for(const [i,reason,explanation,options] of data.q){
          if(reason!==null)questions[i].reason=reason;
          if(explanation!==null)questions[i].explanation=explanation;
          if(options!==null)questions[i].notes=options;
        }
        loaded.add(book);
      });
      request.catch(()=>notes.delete(book));
      notes.set(book,request);
    }
    return notes.get(book);
  }
  function explain(q){
    if(q.extra)return;
    const need=new Set(q.parts.map(p=>works[p.work].book));
    if(q.focus)need.add(q.focus);
    for(const v of loaded)need.delete(v);
    if(need.size)return Promise.all([...need].map(bookNotes));
  }
  return {works,all,version,contentVersion:content,transfers,isolated,skippedPairs,legacyLines,explain,bookNotes};
}
