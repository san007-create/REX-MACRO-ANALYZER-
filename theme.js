(() => {
  'use strict';
  let mode = 'light';
  try {
    const saved = localStorage.getItem('sd-theme');
    if (['light', 'dark', 'auto'].includes(saved)) mode = saved;
  } catch {}
  function newYorkSession() {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit',
      minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).map(p => [p.type, p.value]));
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    return !['Sat', 'Sun'].includes(parts.weekday) && minutes >= 1020 && minutes < 1260;
  }
  function applyTheme() {
    const resolved = mode === 'auto' ? (newYorkSession() ? 'dark' : 'light') : mode;
    if (document.documentElement.dataset.theme !== resolved) {
      document.documentElement.dataset.theme = resolved;
      window.dispatchEvent(new CustomEvent('desk-theme', { detail: resolved }));
    }
  }
  applyTheme();
  document.addEventListener('DOMContentLoaded', () => {
    const selector = document.getElementById('themeMode');
    if (!selector) return;
    selector.value = mode;
    selector.title = 'Auto uses dark mode from 17:00 to 21:00 IST on weekdays.';
    selector.addEventListener('change', () => {
      mode = selector.value;
      try { localStorage.setItem('sd-theme', mode); } catch {}
      applyTheme();
    });
  });
  setInterval(() => { if (mode === 'auto') applyTheme(); }, 30000);
})();
