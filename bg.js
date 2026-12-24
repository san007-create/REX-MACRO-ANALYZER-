(() => {
  // To use your own photo, replace the matching bg-name.jpg file.
  const names = {goldOverview:'gold', sessions:'sessions', calendarPanel:'calendar', macroPanel:'macro', fedPanel:'fed', communityPanel:'community', riskPanel:'risk', tradeJournal:'journal', journey:'journey'};
  const layer = document.createElement('div'); layer.id = 'pageBg'; layer.setAttribute('aria-hidden', 'true');
  document.body.prepend(layer);
  // Short links such as #gold or #risk work too.
  const ids = Object.fromEntries(Object.entries(names).map(([id, n]) => [n, id]));
  const show = key => {
    const name = names[key] || (ids[key] ? key : null);
    if (name) layer.style.backgroundImage = 'url(bg-' + name + '.jpg)';
  };
  const fromHash = () => {
    const key = location.hash.slice(1);
    show(names[key] || ids[key] ? key : 'goldOverview');
    if (ids[key] && !document.getElementById(key)) document.getElementById(ids[key])?.scrollIntoView();
  };
  addEventListener('hashchange', fromHash);
  // Also covers tapping the same menu item again.
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) show(a.getAttribute('href').slice(1)); }, true);
  fromHash();
})();
