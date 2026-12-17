import {ranges} from './quote-ranges.js?v=164732ea149d';

// Excerpts only change the display. Keep every position relative to the source
// so repeated words and multiple target occurrences remain independently marked.
export function showQuote(body,meta,part) {
  const {spans}=part, text=part.display||part.text;
  const cuts=!part.display && ranges[part.id];
  const brief=cuts && spans.every(([a,b])=>cuts.some(([x,y])=>x<=a && b<=y));
  const draw=full=>{
    body.replaceChildren();
    for (const [lo,hi] of full?[[0,text.length]]:cuts) {
      if(body.childNodes.length)body.append('……');
      let cursor=lo;
      for(const [a,b] of spans){
        if(a<lo || b>hi)continue;
        const tag=document.createElement('mark');
        tag.textContent=text.slice(a,b);
        body.append(text.slice(cursor,a),tag);
        cursor=b;
      }
      body.append(text.slice(cursor,hi));
      const section=text.slice(lo,hi);
      if(!full && section.includes('“') && !section.includes('”'))body.append('……”');
    }
  };
  draw(!brief);
  if(!brief)return;
  const more=document.createElement('button');
  more.type='button';
  more.className='quote-toggle';
  more.textContent='展开原句';
  more.setAttribute('aria-expanded','false');
  more.onclick=()=>{
    const full=more.getAttribute('aria-expanded')==='false';
    draw(full);
    more.textContent=full?'收起原句':'展开原句';
    more.setAttribute('aria-expanded',String(full));
  };
  meta.append(more);
}
