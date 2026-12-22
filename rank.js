import {nickname,claimed} from './nicknames.js?v=15fe650ab6ca';
const $=id=>document.getElementById(id),slot=window.czSlot,score=window.czScore;
const sources={daily:'每日任务',practice:'专项自测',lesson:'篇后练习',final:'期末复习',exam:'中考复习'};
const percent=(hits,n)=>n?Math.round(1000*hits/n)/10+'%':'—';
function notice(message,login=false){
  $('notice').textContent=message;
  $('notice').hidden=!message;
  if(login){
    const a=document.createElement('a');a.href='./account.html';a.textContent='登录 / 注册';$('notice').append(a);
  }
}
function clear(){
 $('results').hidden=true;$('detail').replaceChildren();$('name').textContent='';
 for(const id of ['correct','rate','days'])$(id).textContent='';
 $('period').textContent='首次作答';
}
function limited(work,ms){let timer;return Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms)})]).finally(()=>clearTimeout(timer))}
async function refresh(){
 if(!slot.active||!slot.current()||!score){clear();$('refresh').parentElement.hidden=true;notice('登录后可查看个人成绩。',true);return}
 if($('refresh').disabled)return;
 $('refresh').disabled=true;
 try{
   await limited(score.flush(),2200).catch(()=>{});
   if(!slot.current())throw Error();
   const data=await limited(score.api({action:'view'}),8000);
   if(!slot.current())throw Error();
   if(data.paused){clear();notice('成绩统计暂时关闭。');return}
   let hits=0,n=0;
   $('name').textContent=nickname(data.nick);
   $('period').textContent=data.opened.split('-').join('.')+' 起的首次作答';
   $('detail').replaceChildren();
   for(const [key,label] of Object.entries(sources)){
     const row=data.detail[key]||{hits:0,attempts:0};
     hits+=row.hits;n+=row.attempts;
     const tr=document.createElement('tr');
     for(const v of [label,row.attempts,row.hits,percent(row.hits,row.attempts)]){
       const td=document.createElement('td');td.textContent=v;tr.append(td);
     }
     $('detail').append(tr);
   }
   $('correct').textContent=hits+' / '+n;
   $('rate').textContent=percent(hits,n);
   $('days').textContent=data.days+' 天';
   const state=score.status();
   notice(state.count?'部分作答还在同步，请稍后刷新。':state.skipped||state.lost?'有作答未计入，请刷新页面后再练习。':'');
   $('results').hidden=false;
 }catch(error){
   if(error.message==='timeout'&&slot.current()){notice('成绩读取较慢，请稍后刷新。');return}
   clear();notice('成绩读取失败，请检查网络或重新登录。',true);
 }finally{$('refresh').disabled=false}
}
$('refresh').onclick=refresh;
window.czRankReady=true;
slot.study(()=>{
 refresh();
 addEventListener('online',refresh);
 addEventListener('cz-session-ended',clear);
 addEventListener('pageshow',e=>{if(e.persisted)refresh()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
});
