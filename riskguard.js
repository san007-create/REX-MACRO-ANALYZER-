(() => {
  const panel = document.getElementById('riskPanel');
  if (!panel) return;
  const KEY = 'sd-riskguard';
  const $ = id => document.getElementById(id);
  const make = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const today = () => new Date().toLocaleDateString('en-CA');
  let s = {day: today(), results: [], maxStreak: 3, pause: 30, until: 0};
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  const box = make('div'); box.style.cssText = 'display:grid;gap:10px;margin-top:16px';
  const field = (label, value, min) => {
    const wrap = make('label', 'field', label), input = make('input');
    input.type = 'number'; input.min = min; input.step = 'any'; input.value = value;
    wrap.append(input); box.append(wrap); return input;
  };
  box.append(make('h3', '', 'Risk guard'), make('p', 'note', 'Log each closed trade. The day resets at midnight on this device. This warns you; it cannot block orders at your broker.'));
  const streakIn = field('Pause after this many losses in a row', s.maxStreak, 1);
  const pauseIn = field('Pause length (minutes)', s.pause, 1);
  const amount = field('Closed trade result (use a minus sign for a loss)', '', -1e12);
  const add = make('button', '', 'Log result'), undo = make('button', '', 'Undo last');
  const out = make('p', 'callout'); out.setAttribute('role', 'status');
  box.append(add, undo, out); panel.append(box);
  const streak = () => { let n = 0; for (let i = s.results.length - 1; i >= 0 && s.results[i] < 0; i--) n++; return n; };
  function show() {
    if (s.day !== today()) { Object.assign(s, {day: today(), results: [], until: 0}); save(); }
    const net = s.results.reduce((a, b) => a + b, 0);
    const limit = Number($('balance').value) * Number($('daily').value) / 100;
    // Larger of the manual "loss used" figure and the logged net loss, to avoid counting twice.
    const used = Math.max(Number($('used').value) || 0, -net, 0);
    const wait = Math.ceil((s.until - Date.now()) / 60000);
    let text;
    if (limit > 0 && used >= limit) text = 'Stop for today. Daily loss limit reached.';
    else if (wait > 0) text = 'Pause. ' + wait + ' min left after ' + streak() + ' losses in a row.';
    else if (limit > 0 && used >= limit * 0.7) text = 'Caution. You have used ' + Math.round(used / limit * 100) + '% of today’s limit.';
    else if (limit > 0) text = 'Within your limits.';
    else text = 'Enter your account balance and daily loss limit above.';
    out.textContent = text + ' Today: ' + s.results.length + ' trades, net ' + net.toFixed(2) + (limit > 0 ? ', room left ' + Math.max(limit - used, 0).toFixed(2) : '') + '.';
  }
  add.onclick = () => {
    const v = Number(amount.value);
    if (!amount.value || !Number.isFinite(v)) return;
    show(); s.results.push(v);
    if (v < 0 && streak() >= s.maxStreak) s.until = Date.now() + s.pause * 60000;
    amount.value = ''; save(); show();
  };
  undo.onclick = () => { s.results.pop(); if (streak() < s.maxStreak) s.until = 0; save(); show(); };
  streakIn.onchange = () => { s.maxStreak = Math.max(1, Math.round(Number(streakIn.value) || 3)); save(); show(); };
  pauseIn.onchange = () => { s.pause = Math.max(1, Number(pauseIn.value) || 30); save(); show(); };
  ['balance', 'daily', 'used'].forEach(id => $(id).addEventListener('input', show));
  setInterval(show, 15000);
  show();
})();
