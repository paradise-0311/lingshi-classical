// One privacy boundary for the student pages. No raw URLs, identifiers or learner content.
(async () => {
  'use strict';
  // Local exclusion generated from the same check as the login form.
  // Login and page views use the same local check. Never include an ID or hash in events.
  async function skipAccountMetrics(owner){
    try{
      if(!owner)return true;
      const key=new TextEncoder().encode('cz-analytics-v1:'+owner);
      const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',key));
      return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')==='07beb3d8698b920dbd624cff9c976a45fdf983874f3c48d2c7011542dfd8cf15';
    }catch{return true}
  }
  const root='/lingshi-classical/';
  const path=location.pathname, quiz=path===root+'quiz.html', reading=path===root+'reading.html';
  const account=path===root+'account.html';
  const home=path===root||path===root+'index.html';
  const active=window===window.top && location.origin==='https://paradise-0311.github.io' && (quiz||home||reading||account);
  const prefix='lingshi.classical.metrics.1.';
  const views={account:['account.html','账号'],home:['','学生自主学习中心'],word:['word','词条详情'],quiz:['quiz.html','词语自测'],reading:['reading.html','原文精读']};
  const version='1.18.2';
  let page=account?'account':quiz?'quiz':reading?'reading':'home';
  const sources=['guide','class','video'];
  const modes=['daily','practice','review'];
  const kinds=['single','meaning','sense','match','odd','groups','usage'];
  const files=['manifest','quiz','index','textbook-index','training','practice-121','final','lesson-order','detail','lesson','core','notes','drill'];
  const failures=['http','network','timeout','integrity','crypto','parse'];
  const labels=new Set(['startup_error','startup_retry','startup_recovered','startup_failed','original_ready','reader_error','material_retry','material_recovered','final_click','final_open','final_start','final_first','final_complete','final_retry','setup_view','book_selected','setup_saved','home_ready','search','word_open',
    'followup_wait','followup_retry','followup_resolved',
    'revisit_answer','lesson_start','lesson_first','lesson_complete','lesson_locate',
    'reading_open','reading_word','reading_parallel','reading_translation','reading_detail',
    'history_open','practice_open','daily_result','practice_result','review_result',
    'quiz_load_error','home_load_error','word_load_error','storage_issue','save_error','quiz_no_profile',
    'temporary','daily_click','practice_click','review_click']);
  const uniquePage=new Set(['book_selected','home_ready','search','storage_issue','temporary','practice_open','history_open','daily_result']);
  const seen=new Set();
  let lastPage, storage='unknown', entry='unknown';
  const slot=window.czSlot;
  const signingIn=account&&!slot?.active;
  let blocked=false,holding=signingIn,identified=false;
  const held=[];
  function disabled(){
    if(blocked||(!identified&&slot?.current&&!slot.current()))return true;
    if(!active || document.prerendering || navigator.globalPrivacyControl) return true;
    const dnt=[navigator.doNotTrack,window.doNotTrack,navigator.msDoNotTrack];
    if(dnt.some(v=>v==='1'||v==='yes'))return true;
    try{return !!localStorage.getItem('umami.disabled')}catch{return true}
  }
  // Match aegis-web-sdk 1.41.18's PV and reportEvent requests without its automatic
  // session tracking, raw URL collection or instrumentation of the learning UI.
  const rumId='lJK0GHy5Zl0l6rYWar';
  const pending=[];
  let timer;
  function reportRum(from,events){
    try{
      if(!rumId || disabled())return;
      const params=new URLSearchParams();
      if(!events)params.set('originFrom',from);
      for(const [key,value] of Object.entries({id:rumId,uin:'',version,aid:'',env:'production',from,referer:''})){
        params.set(key,value);
      }
      // Tencent validates the configured host via Referer. Send only the origin.
      const options={credentials:'omit',referrerPolicy:'origin',redirect:'error',keepalive:true,cache:'no-store'};
      if(events){
        options.method='POST';
        options.headers={'Content-Type':'application/json'};
        options.body=JSON.stringify({payload:JSON.stringify(events)});
      }
      const endpoint=events?'events':'pv';
      fetch('https://rumt-zh.com/collect/'+endpoint+'?'+params,options).catch(()=>{});
    }catch{/* Optional. Never retry, store failed reports or interrupt the page. */}
  }
  function flushRum(){
    clearTimeout(timer);
    if(pending.length)reportRum(pending[0].originFrom,pending.splice(0));
  }
  function mirror(view,name,data){
    const from=location.origin+root+views[view][0];
    if(pending.length && pending[0].originFrom!==from)flushRum();
    if(!name)return reportRum(from);
    // Only use categories already validated below. No general-purpose event data.
    const diagnosis=name.startsWith('cz_startup_')||name.startsWith('cz_runtime_');
    const reason=data.reason||(name==='cz_runtime_ready'&&data.attempt===2?'fallback':'');
    // Keep page and cohort in ext1/ext2. Only encode bounded, validated fields.
    const terminal=name==='cz_home_load_error'||name==='cz_quiz_load_error';
    const material=terminal||name==='cz_material_retry'||name==='cz_material_recovered';
    const ext3=name.startsWith('cz_auth_')?[reason,data.load_time].join('_'):material?[data.reason||(name==='cz_material_recovered'?'ok':'unknown'),
      data.file,data.attempt,data.stage,data.phase,data.gap,data.deadline,data.step].map(x=>x||'na').join('_'):
      diagnosis&&reason?[reason,data.load_time,data.background==='yes'?'bg':''].filter(Boolean).join('_'):
      data.load_time||data.reason||data.mode||data.step||'';
    pending.push({name,originFrom:from,ext1:view,ext2:data.group,ext3});
    // A manual reload may immediately navigate away from the failing page.
    if(terminal || pending.length>=10 || document.visibilityState==='hidden')flushRum();
    else if(pending.length===1)timer=setTimeout(flushRum,250);
  }
  function send(view,name,data){
    if(disabled())return;
    if(holding){
      if(held.length<48)held.push([view,name,data]);
      return;
    }
    const [suffix,title]=views[view];
    const payload={website:'70f86913-9198-43d3-8712-e24673347189',hostname:location.hostname,
      url:root+suffix,title,referrer:'',screen:screen.width+'x'+screen.height,language:navigator.language};
    if(name){payload.name='cz_'+name;payload.data=data}
    try{
      fetch('https://gateway.umami.is/api/send',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error',keepalive:true,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type:'event',payload})}).catch(()=>{});
    }catch{}
    try{if(rumId)mirror(view,payload.name,data)}catch{}
  }
  function pageView(view){
    if(lastPage===view||disabled())return;
    lastPage=view;
    send(view);
  }
  const today=()=>{
    const d=new Date();
    return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  };
  function read(area,key){
    try{return window[area].getItem(prefix+key)}catch{return null}
  }
  function write(area,key,val){
    try{window[area].setItem(prefix+key,val);return true}catch{return false}
  }
  function getState(){
    if(storage!=='local')return {};
    try{
      const s=JSON.parse(read('localStorage','start'));
      if(s && Number.isInteger(s.day) && sources.concat('unknown').includes(s.source)) return s;
    }catch{}
    return {};
  }
  let stopWatching=()=>{};
  function watchOptions(mode,kind,goal) {
    stopWatching();
    const box=document.querySelector('#choices');
    if(!box)return;
    let frame;
    const measure=()=>{
      if(!box.isConnected || !box.querySelector('button:enabled'))return stopWatching();
      if(document.visibilityState!=='visible')return;
      const v=window.visualViewport, top=v?.offsetTop||0, left=v?.offsetLeft||0;
      const bottom=top+(v?.height||innerHeight),right=left+(v?.width||innerWidth);
      const choices=Array.from(box.querySelectorAll('button:enabled'));
      const count=choices.filter(b=>{
        const r=b.getBoundingClientRect();
        return r.height>0 && r.width>0 && r.top>=top && r.left>=left &&
          r.bottom<=bottom+0.5 && r.right<=right+0.5;
      }).length;
      const fit=count===choices.length?'all':count?'some':'none';
      safe('first_layout',{mode,kind,goal,fit});
      if(count) {
        safe('first_visible',{mode,kind,goal,fit});
        stopWatching();
      }
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure)};
    const hooks=[[window,'scroll'],[window,'resize'],[document,'visibilitychange'],
      [window.visualViewport,'resize'],[window.visualViewport,'scroll']];
    stopWatching=()=>{
      cancelAnimationFrame(frame);
      for(const [obj,event] of hooks)obj?.removeEventListener(event,schedule);
    };
    for(const [obj,event] of hooks)obj?.addEventListener(event,schedule,{passive:true});
    schedule();
  }
  // Pass strictly bounded actions and categories. Never accept arbitrary event data.
  function metric(action,{mode,goal,store,first,last,credit,completed,kind,fit,via,
    stage,file,reason,attempt,elapsed,inline,firstByte,entry:entryTime,transfer,background,
    phase,gap,deadline,step}={}){
    if(disabled())return;
    if(action==='daily_view'){page='quiz';pageView(page);return}
    if(home&&['return_shown','return_click','return_skip'].includes(action))return send(page,action,{version});
    if(['local','temporary','memory'].includes(store))storage=store;
    if(action==='storage_issue')storage='blocked';
    const day=today(), state=getState();
    const setup=action==='setup_view';
    if(setup && storage==='local' && state.day===undefined){
      state.day=day;state.source=entry;
      state.version=version;
      if(write('localStorage','start',JSON.stringify(state))){
        write('sessionStorage','first',String(Date.now()));
      }else{storage='blocked';delete state.day}
    }else if(setup && state.day!==undefined)return;
    const age=day-state.day;
    const info={version,source:state.source||entry,storage,
      group:age===0?'first_day':age===1?'next_day':age>1?'later':'other'};
    if(state.day!==undefined){
      info.first_version=['1.6.0','1.7.0','1.7.1','1.8.0','1.8.1','1.9.0','1.9.1','1.9.2','1.9.3','1.9.4','1.9.5','1.10.0','1.11.0','1.12.0','1.12.1','1.13.4','1.13.5',version].includes(state.version)?state.version:'1.5.4';
    }
    if(modes.includes(mode))info.mode=mode;
    if([5,10,15].includes(goal))info.goal=goal;
    if(kinds.includes(kind))info.kind=kind;
    if(['all','some','none'].includes(fit))info.fit=fit;
    if(['quit','home','pagehide'].includes(via))info.via=via;
    if(['materials','catalog','profile','render','entry','runtime','document'].includes(stage))info.stage=stage;
    if(files.includes(file))info.file=file;
    if(['headers','first','body','buffer','cache','verify'].includes(phase))info.phase=phase;
    if(['idle','total','fixed'].includes(deadline))info.deadline=deadline;
    if(['setup','pair','after2','home','quiz'].includes(step))info.step=step;
    if(Number.isFinite(gap)&&gap>=0)info.gap=gap<1000?'lt1s':gap<5000?'1to5s':
      gap<8000?'5to8s':gap<12000?'8to12s':'ge12s';
    if(failures.includes(reason)||['module','script','version','offline','syntax','fallback','document_wait','module_wait'].includes(reason))info.reason=reason;
    if(attempt===1||attempt===2)info.attempt=attempt;
    if(Number.isFinite(elapsed)&&elapsed>=0)info.duration=elapsed<2000?'under2s':
      elapsed<5000?'2to5s':elapsed<9000?'5to9s':elapsed<15000?'9to15s':'over15s';
    const round=ms=>Math.min(1800000,Math.round(ms/50)*50);
    const runtime=['runtime_ready','runtime_retry','runtime_slow','runtime_error'].includes(action);
    const startup=['startup_retry','startup_error','startup_recovered','startup_failed'].includes(action);
    if(action==='page_load'||setup||startup||runtime){
      const timing=window.czStartup?.();
      const hidden=background??timing?.background;
      if(typeof hidden==='boolean')info.background=hidden?'yes':'no';
      if(!runtime){
        for(const [k,v] of [['first_byte_ms',firstByte??timing?.firstByte],['entry_ms',entryTime??timing?.entry],['transfer_ms',transfer??timing?.transfer]]){
          if(Number.isFinite(v)&&v>=0)info[k]=round(v);
        }
      }
    }
    if(Number.isFinite(elapsed)&&elapsed>=0 &&
       (runtime||startup||['page_load','setup_view','first_visible','first_followup_ready','followup_resolved','resume_ready','wait_hidden','wait_return'].includes(action))){
      info.load_ms=round(elapsed);
      info.load_time=elapsed<=1000?'within1s':elapsed<=3000?'1to3s':elapsed<=5000?'3to5s':
        elapsed<=10000?'5to10s':elapsed<=15000?'10to15s':'over15s';
    }
    const emit=name=>send(action==='word_open'?'word':page,name,info);
    function once(name){
      if(!seen.has(name)){seen.add(name);emit(name)}
    }
    function dayOnce(name){
      if(storage==='local'){
        if(read('localStorage',name)===String(day))return;
        if(write('localStorage',name,String(day)))return emit(name);
      }
      once(name);
    }
    if(action==='home_visible')return once(action);
    if(action==='page_load')return once(action);
    if(runtime)return emit(action);
    if(['first_start','first_followup_ready','resume_start','resume_ready','wait_hidden','wait_return'].includes(action))return once(action);
    if(labels.has(action)){
      if(action==='reading_open'){
        for(const k of ['reading_use','reading_word','reading_parallel','reading_translation','reading_detail'])seen.delete(k);
      }else if(action.startsWith('reading_'))once('reading_use');
      if(['daily_result','revisit_answer'].includes(action))return dayOnce(action);
      if(uniquePage.has(action)||setup||(action.startsWith('reading_')&&action!=='reading_open'))return once(action);
      return emit(action);
    }
    if(!modes.includes(mode))return;
    if(['first_layout','first_visible','first_tap','first_leave'].includes(action)){
      if(age!==0 || !state.ready || state.answered || state[action])return;
      if(action==='first_leave'&&state.first_tap)return;
      state[action]=true;
      write('localStorage','start',JSON.stringify(state));
      emit(action);
      return;
    }
    if(action==='ready'){
      if(mode==='daily')dayOnce('daily_ready');
      else if(first)emit(mode+'_ready');
      if(age===0&&!state.ready){
        state.ready=true;write('localStorage','start',JSON.stringify(state));emit('first_ready');
      }
      if(!inline&&age===0&&!state.answered&&!state.first_visible)watchOptions(mode,kind,goal);
      return;
    }
    if(action!=='answer')return;
    stopWatching();
    // Called only after the answer and progress have committed to the store.
    if(mode==='daily')dayOnce('daily_first');
    else {
      if(first)emit(mode+'_first');
      if(last)emit(mode+'_complete');
    }
    if(credit){
      if(credit===1)emit('goal_start');
      emit('goal_credit');
      if(completed)emit('goal_done');
    }
    let changed=false;
    if(age===0 && !state.answered){
      changed=true;
      state.answered=true;
      const elapsed=Date.now()-Number(read('sessionStorage','first'));
      if(elapsed>=0&&elapsed<1800000)emit('first_visit_answer');
      emit('day1_answer');
    }
    if(age===0 && completed && credit && !state.finished){
      changed=true;state.finished=true;emit('day1_goal');
    }
    if(age===1 && state.answered && !state.returned){
      changed=true;state.returned=true;emit('day2_answer');
      if(state.finished)emit('day2_after_goal');
    }
    if(changed)write('localStorage','start',JSON.stringify(state));
  }
  function safe(...args){try{metric(...args)}catch{/* optional */}}
  function observe(){
    if(disabled())return;
    try{
      const src=new URLSearchParams(location.search).get('src');
      const current=sources.includes(src)?src:read('sessionStorage','source');
      if(sources.includes(current)){entry=current;write('sessionStorage','source',current)}
      storage='local';
      try{if(sessionStorage.getItem((window.czSlot.space+"growth.v1.temporary"))!==null)storage='temporary'}catch{}
      if(!home)pageView(page);
      else if(!document.getElementById('reader')){
        if(!location.hash.startsWith('#word/'))pageView('home');
        document.addEventListener('DOMContentLoaded',watchHome,{once:true});
      }else watchHome();
      function watchHome(){
        const reader=document.getElementById('reader'),content=document.getElementById('content');
        const check=()=>{
          try{
            if(page==='quiz')return;
            if(!reader.hidden){if(content.querySelector('h1'))pageView('word')}
            else if(!location.hash.startsWith('#word/'))pageView('home');
          }catch{}
        };
        const observer=new MutationObserver(check);
        observer.observe(reader,{attributes:true,attributeFilter:['hidden']});
        observer.observe(content,{childList:true});
        check();
      }
    }catch{}
    window.czInstall?.(safe);
  }
  if(active&&slot?.active)blocked=await skipAccountMetrics(slot.active.owner);
  if(blocked||!active || (!document.prerendering && disabled())){window.czInstall?.(()=>{});return}
  if(signingIn){
    // A guest can be signing in to the test account. Keep the login page
    // and gate events in memory until the owner is known or the guest leaves.
    function release(){
      holding=false;
      for(const row of held.splice(0))send(...row);
    }
    window.czCheckLoginMetrics=()=>{
      const decision=slot.skipLoginMetrics;
      if(!decision)return;
      holding=true;
      decision.then(skip=>{
        if(decision!==slot.skipLoginMetrics)return;
        if(skip){
          blocked=true;
          held.length=pending.length=0;
          clearTimeout(timer);
        }else{
          identified=true;
          release();
        }
      });
    };
    window.czCheckLoginMetrics();
    window.addEventListener('pagehide',()=>{
      if(!slot.skipLoginMetrics&&slot.current())release();
    });
  }
  if(account){
    window.czReportRegistration=()=>{
      if(!window.czReturnRegistered)return;
      window.czReturnRegistered=false;
      send('account','return_registered',{version});
    };
    window.czReportRegistration();
  }
  // Only fixed categories and coarse time buckets. Never accept user values or URLs.
  let allowance=24;
  const stages=['gate','account','login','sync','register','recover'];
  const reasons=['ok','slow','module','network','timeout','offline','guest','retry','busy','conflict','pending','recovered','rejected'];
  window.czAuthMetric=(stage,reason,ms)=>{
    if(!stages.includes(stage)||!reasons.includes(reason)||disabled()||allowance<=0)return;
    allowance--;
    const load_time=!Number.isFinite(ms)?'na':ms<500?'under500':ms<1500?'under1500':ms<3000?'under3000':ms<8000?'under8000':'over8000';
    send(page,'auth_'+stage,{reason,load_time,version});
  };
  for(const args of window.czAuthQueue||[])if(Array.isArray(args))window.czAuthMetric(...args);
  window.czAuthQueue=[];
  window.czFinishMetric=(event,mode,group)=>{
    if(!['eligible','shown','click','missed','retry','registered','signed','offer','existing','save','synced','late'].includes(event)||
       !['daily','practice','review','final','exam'].includes(mode)||
       !['guest','new','empty','existing'].includes(group))return;
    send(page,'finish_'+event,{mode,group,version});
  };
  for(const args of window.czFinishQueue||[])if(Array.isArray(args))window.czFinishMetric(...args);
  window.czFinishQueue=[];

  window.addEventListener('pagehide',flushRum);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushRum()});
  window.addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    lastPage=undefined;
    try{pageView(page==='home'&&!document.getElementById('reader').hidden?'word':page)}catch{}
  });
  if(document.prerendering)document.addEventListener('prerenderingchange',observe,{once:true});
  else observe();
})();
