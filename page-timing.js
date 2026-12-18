// Run before the inline styles. DOMContentLoaded is only the observation
// point. responseEnd measures the document itself, even on a slow CPU.
const entry=performance.now();
let background=document.hidden;
document.addEventListener('visibilitychange',()=>{if(document.hidden)background=true});
window.czStartup=()=>{
  const fields={entry,background};
  try{
    const nav=performance.getEntriesByType?.('navigation')?.[0]||performance.timing;
    const start=nav?.navigationStart||0;
    if(nav?.responseStart>start){
      fields.firstByte=nav.responseStart-start;
      if(nav.responseEnd>=nav.responseStart){
        fields.transfer=nav.responseEnd-nav.responseStart;
        fields.elapsed=nav.responseEnd-start;
      }
    }
  }catch{/* Timing is optional even in restricted webviews. */}
  return fields;
};
document.addEventListener('DOMContentLoaded',()=>{
  window.czStudy?.('page_load',window.czStartup());
},{once:true});
