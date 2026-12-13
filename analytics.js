// Page views for the student site in the shared Umami Cloud property.
(() => {
  'use strict';
  const root = '/lingshi-classical/';
  const quiz = location.pathname === root + 'quiz.html';
  if (window !== window.top || location.origin !== 'https://paradise-0311.github.io') return;
  if (!quiz && location.pathname !== root && location.pathname !== root + 'index.html') return;

  const reader = document.getElementById('reader');
  const content = document.getElementById('content');
  let lastPage;

  function optedOut() {
    const dnt = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack];
    if (navigator.globalPrivacyControl || dnt.some(value => value === '1' || value === 'yes')) return true;
    try {
      return !!localStorage.getItem('umami.disabled');
    } catch {
      return true;
    }
  }

  function pageView() {
    if (document.prerendering || optedOut()) return;
    // Never forward the real URL, document title, search terms or learning records.
    let page = '', title = '学生自主学习中心';
    if (quiz) {
      page = 'quiz.html';
      title = '词语自测';
    } else if (!reader.hidden) {
      if (!content.querySelector('h1')) return; // Skip loading and error states.
      page = 'word';
      title = '词条详情';
    } else if (location.hash.startsWith('#word/')) {
      return; // The initial deep link has not rendered yet.
    }
    if (page === lastPage) return;
    lastPage = page;
    const payload = {
      website: '70f86913-9198-43d3-8712-e24673347189',
      hostname: location.hostname, url: root + page, title, referrer: '',
      screen: screen.width + 'x' + screen.height, language: navigator.language
    };
    fetch('https://gateway.umami.is/api/send', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      keepalive: true, headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({type: 'event', payload})
    }).catch(() => {}); // Analytics is optional and must not block study.
  }

  if (!quiz) {
    if (!reader || !content) return;
    const observer = new MutationObserver(pageView);
    observer.observe(reader, {attributes: true, attributeFilter: ['hidden']});
    observer.observe(content, {childList: true});
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      lastPage = undefined;
      pageView();
    }
  });
  document.addEventListener('prerenderingchange', pageView, {once: true});
  pageView();
})();
