// This block runs after the form, before the directory and the full homepage script.
// No read of a legacy or recoverable record may be treated as a fresh start.
import {key} from './growth-store.js?v=9656bd9e0d74';
import {storageKey} from './quiz-core.js?v=a867f01b5b01';
import {scopes, targets, catalogue} from './growth.js?v=160df5729e6b';
import {newOpening, restoreOpening, openPair} from './opening.js?v=1612f1e68d60';

const $=s=>document.querySelector(s);
const volumes=catalogue(['七上','七下','八上','八下','九上','九下'].map(book=>({book})));
let app, attach, pair;
const attached=new Promise(resolve=>{attach=resolve});
const fresh=canStartSetup();
const saved=restoreOpening(key,fresh);
async function connectWithinDeadline(){
  let timer;
  try {
    return app || await Promise.race([attached,new Promise(ok=>{timer=setTimeout(()=>ok(null),14000)})]);
  } finally { clearTimeout(timer); }
}
function start(entry,resumed=false){
  if(pair)return;
  pair=entry;
  app?.opened();
  let handlers;
  // The journal and answer controls are live even if the HTML stream stops here.
  openPair(entry,{
    current:()=>handlers?.current()??true,
    ready:async()=>{
      const main=await connectWithinDeadline();
      if(!main)return;
      handlers??=main.handlers(entry);
      return handlers.ready();
    },
    retry:()=>{if(!app){location.reload();return false}return true},
    temporary:()=>handlers?.temporary(),
    canTemporary:()=>handlers?.canTemporary(),
    continueTask:()=>handlers.continueTask(),
    home:()=>location.replace('./')
  },resumed);
}
// Do not show an empty form until legacy and recoverable records are ruled out.
function canStartSetup() {
  try {
    return [key,key+'.backup',storageKey,storageKey+'.backup'].every(k => localStorage.getItem(k) === null)
      && sessionStorage.getItem(key+'.temporary') === null;
  } catch { return false; }
}
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

let hintTimer;
function clearSelectionHint() {
  clearTimeout(hintTimer);
  $('#grades-hint').textContent = '';
  $('#volumes-hint').textContent = '';
}
function promptSelection(group, message) {
  clearSelectionHint();
  const input = $(group + ' input:enabled');
  input?.focus();
  $(group + '-hint').textContent = message;
  $(group).closest('fieldset').scrollIntoView({block:'nearest'});
  hintTimer = setTimeout(clearSelectionHint, 2400);
}

function profileForm(current,temporary=false) {
  const direct = !current && !temporary;
  clearSelectionHint();
  $('#alert').hidden = true;
  $('#profile').hidden = false;
  if($('#home'))$('#home').hidden=true;
  $('#change-profile').hidden=true;
  const draft = current ? {...current} : {grade:'',volume:'',learningScope:'current_volume', dailyTarget:10};
  const setScene=()=>{document.documentElement.dataset.volume=volumes.find(v=>v.volume===draft.volume)?.code||''};
  setScene();
  $('#cancel-profile').hidden = !current;
  $('#profile').classList.toggle('direct', direct);
  $('#grade-step').hidden = direct;
  $('#browse').hidden = $('#adjust').hidden = !direct;
  $('#welcome').textContent = current ? '学习设置' : direct ? '今天学哪一册？' : '开启你的文言学习之旅';
  $('#guidance').hidden = !current;
  const save = $('#save-profile');
  save.textContent = current ? '保存设置' : direct ? '开始今日学习' : '开启学习';
  function expandPreferences(open) {
    $('#preferences').hidden = !open;
    $('#adjust').setAttribute('aria-expanded', String(open));
    $('.adjust-label span').textContent = open ? '收起' : '调整';
  }
  expandPreferences(!direct);
  $('#adjust').onclick = () => expandPreferences($('#preferences').hidden);
  function summary() {
    if (!direct) return;
    const scope = draft.volume === '九年级下册' ? '中考复习 · 六册' :
      draft.learningScope === 'cumulative' ? '跨册综合复习' : '本册学习';
    $('#plan-summary').textContent = scope + ' · 每日 ' + draft.dailyTarget + ' 题';
  }
  function pending(busy) {
    for (const el of document.querySelectorAll('#profile-form fieldset, #profile-form button')) el.disabled = busy;
  }
  async function browse(action) {
    if (save.disabled)return;
    if(!app){
      pending(true);
      const main=await connectWithinDeadline();
      pending(false);
      if(!main)return location.reload();
    }
    return app.browse(action,draft,pending);
  }
  $('#browse-term').onclick = () => {
    const book = volumes.find(v=>v.volume===draft.volume)?.code;
    location.assign('quiz.html?view=final' + (book ? '&book='+encodeURIComponent(book) : ''));
  };
  $('#browse-words').onclick = () => browse('words');
  $('#browse-lessons').onclick = () => browse('lessons');
  function choices(group,field,items,change) {
    const container = $('#'+group);
    container.replaceChildren();
    for (const [value,label] of items) {
      const option = node('label');
      const radio = node('input');
      radio.type = 'radio';
      radio.name = field;
      radio.required = field === 'grade' || field === 'volume';
      radio.disabled = value === null;
      radio.value = value ?? '';
      radio.checked = !radio.disabled && value === draft[field];
      radio.onchange = () => {
        clearSelectionHint(); draft[field] = value; change?.(); summary();
        setScene();
        if (!current && field==='volume') window.czStudy?.('book_selected');
      };
      option.append(radio,node('span','choice',label));
      if(direct && field==='volume')option.dataset.volume=label;
      container.append(option);
    }
  }
  function updateVolumes() {
    const options = volumes.filter(b => b.grade === draft.grade);
    if (!options.some(b => b.volume === draft.volume)) draft.volume = '';
    choices('volumes','volume',options.length ? options.map(b => [b.volume,b.volume.slice(-2)]) :
      [[null,'上册'],[null,'下册']],updateScope);
    updateScope();
  }
  let preference = draft.learningScope;
  function updateScope(){
    const exam=draft.volume==='九年级下册';
    if(exam)draft.learningScope='cumulative';
    choices('scopes','learningScope',exam?[['cumulative','中考复习 · 七上至九下六册']]:Object.entries(scopes),
      () => { if (!exam) preference = draft.learningScope; });
  }
  if (direct) {
    choices('volumes','volume',volumes.map(b => [b.volume,b.code]),() => {
      draft.grade = volumes.find(b => b.volume === draft.volume).grade;
      draft.learningScope = preference;
      updateScope();
    });
    updateScope();
    summary();
  } else {
    choices('grades','grade',[...new Set(volumes.map(b => b.grade))].map(g => [g,g]),updateVolumes);
    updateVolumes();
  }
  choices('targets','dailyTarget',targets.map(n => [n,n+' 道题']));
  $('#cancel-profile').onclick = () => app.cancel();
  $('#profile-form').onsubmit = async event => {
    event.preventDefault();
    if (pair || save.disabled || (app && !app.allowed())) return;
    if (!direct && !draft.grade) return promptSelection('#grades','请先选择年级');
    if (!volumes.some(b => b.grade === draft.grade && b.volume === draft.volume)) {
      return promptSelection('#volumes','请选择教材册次');
    }
    clearSelectionHint();
    if(direct && canStartSetup()){
      const entry=newOpening(draft);
      if(entry){pending(true);start(entry);return}
      if(restoreOpening(key,true))return location.reload();
    }
    if(!app || (fresh && !current && !canStartSetup() && !temporary))return location.reload();
    return app.persist(current,direct,draft,pending,save);
  };
  window.scrollTo(0,0);
  if (!current) window.czStudy?.('setup_view',{...window.czStartup?.(),store:app?.storageMode()||'local',elapsed:performance.now()});
}

window.czEntry={
  fresh, profileForm, get opening(){return !!pair},
  get step(){return pair?(pair.answers.length===2?'after2':'pair'):undefined},
  connect(main){app=main;attach(main)}
};
if(saved)start(saved,true);
else if(fresh){
  $('#startup').hidden=true;
  profileForm(null);
}
if(saved||fresh)window.czBooted?.();
