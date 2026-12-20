// Shared by the homepage bundle and the standalone reader. The build inlines
// this module in reading.html so opening a lesson needs no extra script fetch.
export function createLessonCatalog(dialog, lessons, {select, current, recent, back}) {
  const tabs = dialog.querySelector('.volume-tabs');
  const banner = dialog.querySelector('.volume-banner');
  const list = dialog.querySelector('.volume-lessons');
  const art = {七上:'snow', 七下:'lotus', 八上:'gorge', 八下:'peach', 九上:'tower', 九下:'journey'};
  const volumes = new Map();
  const label = (tag, text, cls) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  for (const item of lessons) {
    if (!volumes.has(item.book)) volumes.set(item.book, []);
    volumes.get(item.book).push(item);
  }

  function browse(book) {
    const items = volumes.get(book);
    const code = book[0] + book.at(-2);
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.book === book));
    banner.querySelector('h3').textContent = book;
    banner.querySelector('small').textContent = '共 ' + items.length + ' 篇';
    // Replace the image to avoid showing the previous book while a new image loads.
    const image = new Image();
    image.alt = '';
    image.onerror = () => { image.hidden = true; };
    image.src = 'assets/catalog/' + art[code] + '.webp';
    banner.querySelector('img').replaceWith(image);

    const active = current?.();
    const last = recent?.(book);
    const rows = items.map(item => {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.lesson = item.key;
      row.append(label('small', item.unit.replaceAll(' ', '')), label('span', item.title, 'lesson-title'));
      if (item.key === active) row.setAttribute('aria-current', 'page');
      if (item.key === active || item.key === last) {
        row.append(label('span', item.key === active ? '正在读' : '上次学习', 'lesson-status'));
      }
      row.onclick = () => {
        dialog.close();
        select(item);
      };
      return row;
    });
    list.replaceChildren(...rows);
    if (back) list.append(back);
    list.scrollTop = 0;
    const marked = list.querySelector('.lesson-status')?.parentElement;
    if (marked && marked.offsetTop + marked.offsetHeight > list.clientHeight) {
      list.scrollTop = marked.offsetTop - (list.clientHeight - marked.offsetHeight) / 2;
    }
  }

  tabs.replaceChildren();
  for (const book of volumes.keys()) {
    const tab = label('button', book[0] + book.at(-2));
    tab.type = 'button';
    tab.dataset.book = book;
    tab.setAttribute('aria-label', book);
    tab.onclick = () => {
      if (tab.getAttribute('aria-pressed') !== 'true') browse(book);
    };
    tabs.append(tab);
  }
  dialog.querySelector('.catalog-close').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  };
  return book => {
    if (!dialog.open) dialog.showModal();
    browse(book);
    tabs.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  };
}

export function lastLesson(book, temporary) {
  try {
    return (temporary ? sessionStorage : localStorage).getItem((window.czSlot.space+"reading.") + book);
  } catch { return null; }
}
