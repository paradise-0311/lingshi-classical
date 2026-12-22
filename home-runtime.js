// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=160df5729e6b';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=9656bd9e0d74';
export {ensureTask} from './recommendation.js?v=c5619e4badde';
export {startSimple} from './first-task.js?v=5b92e0a36814';
export {mergeOpening} from './opening-record.js?v=ea35665ff466';
export {yesterday, reviewLine} from './revisit.js?v=8bc105b681c6';

// A cached old HTML shell can still reference this URL as its main script.
// Move that shell to the current entry, retaining the route and all local data.
if (document.querySelector('script[type="module"][src^="home.bundle.js"]')) {
  const target=new URL(location.href);
  if(target.searchParams.get('v')!=='192'){
    target.searchParams.set('v','192');
    location.replace(target.href);
  } else {
    document.getElementById('startup').textContent='页面加载未完成，请刷新。';
  }
}
