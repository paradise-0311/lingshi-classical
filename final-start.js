import {createReview} from './term-review.js';
import {catalogue,allowedBooks,targets} from './growth.js';
import {GrowthStore,key} from './growth-store.js';
import {storageKey} from './quiz-core.js';
import {entry,takeResult} from './handoff.js';
import {homeTitle} from './product.js';
import {version,volumes} from './final-seeds.js';
import {termPool} from './final-parts.js';

const works=volumes.map(book=>({book}));
const slot=window.czSlot;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
function context(books){
  // Current papers use a separate namespace and do not edit the general bank.
  // Let the full reader handle migrations, recovery, snapshots and older rounds.
  try{
    if(sessionStorage.getItem(slot.space+'term.v1')!==null ||
       sessionStorage.getItem(key+'.temporary')!==null)return null;
    const raw=localStorage.getItem(key);
    const old=localStorage.getItem(key+'.backup');
    if(raw===null){
      if(old!==null||[storageKey,storageKey+'.backup'].some(k=>localStorage.getItem(k)!==null))return null;
      return {};
    }
    const head=JSON.parse(raw),p=head.profile;
    if(head.version!=='growth-v1'||head.schema!==1||!natural(head.revision)||
        head.snapshot||head.practice?.version!==version||head.practice?.schema!==2||
        !head.dailyTasks||!head.dailyRecords||!head.questionProgress||
        !targets.includes(p?.dailyTarget)||!natural(p.createdAt)||!natural(p.updatedAt))return null;
    if(old!==null){
      const backup=JSON.parse(old);
      if(backup.snapshot||backup.version!=='growth-v1'||backup.schema!==1||
          backup.practice?.version!==version||backup.practice?.schema!==2)return null;
    }
    allowedBooks(books,p);
    return {profile:p,revision:head.revision};
  }catch{return null}
}
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function button(text,onclick,cls='solid'){
  const b=el('button',text,cls);
  b.type='button';b.onclick=onclick;
  return b;
}
// Called only after account verification and any cloud recovery have completed.
export function start(){
  const books=catalogue(works);
  const state=context(books);
  if(!state)return false;
  if(!slot.current())return true;
  const stage=document.getElementById('stage'),warning=document.getElementById('warning');
  const message=text=>{warning.textContent=text;warning.hidden=!text};
  function show(...children){
    stage.replaceChildren(...children);
    stage.focus({preventScroll:true});window.scrollTo(0,0);
  }
  async function prepare(code){
    // Only a verified account with *no* growth record may create a blank
    // profile here. GrowthStore uses the same lock, backup and stale checks.
    const empty=context(books);
    if(!slot.active||!slot.current()||!empty||empty.profile||localStorage.getItem(slot.space+'opening.1'))throw Error('stale');
    const store=new GrowthStore({version,works,all:new Map()});
    await store.open();
    if(!slot.current()||store.issue||store.raw!==null||!store.data||store.temporary||store.changed())throw Error('stale');
    const {grade,volume}=books.find(b=>b.code===(code==='中考'?'九下':code.replace(/^累计/,'')));
    const at=Date.now();
    const profile={grade,volume,dailyTarget:10,createdAt:at,updatedAt:at,
      learningScope:code.startsWith('累计')||code==='中考'||code==='九下'?'cumulative':'current_volume'};
    await store.save({...store.data,profile});
    if(!slot.current())throw Error('stale');
    state.profile=profile;state.revision=store.data.revision;
    window.czStudy?.('setup_saved',{goal:10});
    return profile;
  }
  const back=takeResult();
  if(back===null){location.replace(slot.active?'./quiz.html?view=history':'./');return true}
  document.title='期末专项复习 · '+homeTitle;
  createReview({books,profile:state.profile,el,button,show,message,prepare,poolFor:termPool,
    finishEntry:(actions,info,retry)=>{
      if(state.profile)entry(actions,{...info,rev:state.revision},retry);
    }}).open(back?.code);
  window.czBooted?.();
  return true;
}
