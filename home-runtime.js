// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=33546ec299ce';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=48a920fbd5c1';
export {ensureTask} from './recommendation.js?v=0e9bb6affeae';
export {startSimple} from './first-task.js?v=5801490e65bc';
export {mergeOpening} from './opening-record.js?v=92e052af5655';
export {yesterday, reviewLine} from './revisit.js?v=81320a7e2972';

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
