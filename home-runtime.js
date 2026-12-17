// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=4cd2a2c68f21';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=5c9e4fdea975';
export {ensureTask} from './recommendation.js?v=6922093cc5f4';
export {startSimple} from './first-task.js?v=000b58ea3fe8';
export {yesterday, reviewLine} from './revisit.js?v=7f948cadf267';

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
