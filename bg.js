(() => {
  // To use your own photo, replace the matching bg-name.jpg file.
  const names = {goldOverview:'gold', sessions:'sessions', calendarPanel:'calendar', macroPanel:'macro', fedPanel:'fed', communityPanel:'community', riskPanel:'risk', tradeJournal:'journal', journey:'journey'};
  const layer = document.createElement('div'); layer.id = 'pageBg'; layer.setAttribute('aria-hidden', 'true');
  document.body.prepend(layer);
  const show = id => { if (names[id]) layer.style.backgroundImage = 'url(bg-' + names[id] + '.jpg)'; };
  const fromHash = () => show(location.hash.slice(1) || 'goldOverview');
  addEventListener('hashchange', fromHash);
  // Also covers tapping the same menu item again.
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) show(a.getAttribute('href').slice(1)); }, true);
  fromHash();
})();
