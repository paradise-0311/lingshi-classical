// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=f2576f8d83ef';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=eeefc4e7d565';
export {ensureTask} from './recommendation.js?v=2769722178df';
export {startSimple} from './first-task.js?v=a19893084cce';
export {yesterday, reviewLine} from './revisit.js?v=dd1a7e5afd71';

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
