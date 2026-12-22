(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const num = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('en-US', {maximumFractionDigits: d}) : '—';
  const signed = (n, d = 2) => Number.isFinite(n) ? (n > 0 ? '+' : '') + num(n, d) : '—';
  const ist = date => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit',
    minute: '2-digit', hourCycle: 'h23'
  }).format(new Date(date)) + ' IST';
  function pill(status, label) {
    const node=el(status === 'error' ? 'button' : 'span', 'deskPill ' + (status === 'live' ? 'live' : status === 'error' ? 'error' : 'cached'),
      '● ' + (label || (status === 'live' ? 'Live' : status === 'error' ? 'Error – retry' : 'Cached (Daily)')));
    if(status === 'error'){
      node.type='button'; node.title='Refresh dashboard feeds';
      node.onclick=()=>{if(!$('syncAll').disabled) $('syncAll').click();};
    }
    return node;
  }
  const clientCache = new Map();
  async function api(path, refresh = false) {
    if (!refresh && clientCache.has(path)) {
      const item = clientCache.get(path);
      if (Date.now() - item.at < 45000) return item.value;
    }
    const url = path + (refresh ? (path.includes('?') ? '&' : '?') + 'refresh=1' : '');
    const response = await fetch(url);
    if (!response.ok) throw Error('Local data service unavailable');
    const value = await response.json();
    clientCache.set(path, {at: Date.now(), value});
    return value;
  }
  const names = ['Gold', 'Sessions', 'Calendar', 'Macro', 'Fed', 'Community', 'Risk', 'Journal', 'Journey'];
  const pages = {};
  const nav = document.querySelector('.deskNav');
  nav.classList.add('deskTabs');
  nav.setAttribute('role', 'tablist');
  nav.replaceChildren();
  for (const name of names) {
    const key = name.toLowerCase();
    const link = el('a', '', name);
    link.href = '#' + key;
    link.id = 'tab-' + key;
    link.setAttribute('role', 'tab');
    link.setAttribute('aria-controls', 'page-' + key);
    nav.append(link);
    const page = el('div', 'deskPage');
    page.id = 'page-' + key;
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', link.id);
    page.hidden = key !== 'gold';
    pages[key] = page;
  }
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  Object.values(pages).forEach(p => main.insertBefore(p, footer));
  const gold = $('goldOverview');
  pages.gold.append(gold);
  const split = gold.querySelector('.goldSplit');
  const prep = $('structureRows').closest('section');
  pages.sessions.append(prep);
  split.style.gridTemplateColumns = '1fr';
  const sessionHeading = $('sessions').previousElementSibling;
  pages.sessions.prepend(sessionHeading, $('sessions'), $('windowStatus').closest('section'));
  pages.sessions.append($('checkTitle').closest('section'), $('notes').closest('section'));
  pages.calendar.append($('calendarPanel'));
  pages.macro.append($('macroPanel'));
  pages.fed.append($('fedPanel'));
  pages.community.append($('communityPanel'));
  pages.risk.append($('riskPanel'));
  pages.journal.append($('tradeJournal'));
  document.querySelectorAll('.layout').forEach(n => n.remove());
  function selectTab(key, update = true) {
    if (!pages[key]) key = 'gold';
    for (const name of names) {
      const k = name.toLowerCase();
      pages[k].hidden = k !== key;
      $('tab-' + k).setAttribute('aria-selected', String(k === key));
      $('tab-' + k).tabIndex = k === key ? 0 : -1;
    }
    if (update && location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
    if (update) window.scrollTo({top:0, behavior:'instant'});
    if (key === 'gold') requestAnimationFrame(() => {
      if (chart && $('deskChart').clientWidth) chart.resize($('deskChart').clientWidth, $('deskChart').clientHeight);
    });
  }
  names.forEach((name, i) => {
    const a = $('tab-' + name.toLowerCase());
    a.onclick = e => { e.preventDefault(); selectTab(name.toLowerCase()); };
    a.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? names.length - 1 :
        (i + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length;
      selectTab(names[next].toLowerCase());
      $('tab-' + names[next].toLowerCase()).focus();
    };
  });
  const initial = location.hash.slice(1).toLowerCase();
  selectTab(initial, false);
  window.addEventListener('hashchange', () => selectTab(location.hash.slice(1).toLowerCase(), false));

  const toolbar = el('div', 'deskToolbar');
  toolbar.innerHTML = '<div class="deskActions"><span id="syncBadge" class="deskPill">Waiting for sync</span><small id="syncTime">Last synced (IST) —</small></div><div class="deskActions"><button id="syncAll">Refresh</button><button id="copyBrief" class="deskPrimary">Copy Pre-Market Brief</button></div>';
  nav.after(toolbar);
  const quotePanel = el('section', 'panel');
  quotePanel.innerHTML = '<div class="deskLine"><div><div class="eyebrow">Cross asset</div><h2>Market quotes</h2></div><span id="quoteStatus"></span></div><div id="quoteGrid" class="deskQuoteGrid" style="display:grid;margin-top:12px"></div><p class="deskNotice">Quotes may be delayed. Futures substitutes are labelled with their actual symbol.</p>';
  gold.querySelector('.goldWrap > section:first-child').after(quotePanel);
  const chartHost = $('goldChart');
  const chartBar = el('div', 'deskActions');
  chartBar.innerHTML = '<label class="field">Timeframe<select id="chartInterval"><option value="15m">15m</option><option value="1h">1H</option><option value="4h">4H</option></select></label><button id="useLive">Use live feed</button><span id="chartStatus"></span>';
  const chartBox = el('div', 'deskChart');
  chartBox.id = 'deskChart';
  chartBox.style.display = 'none';
  chartHost.before(chartBar, chartBox);
  const attribution=el('p','deskNotice');
  const tradingView=el('a','','TradingView Lightweight Charts™');
  tradingView.href='https://www.tradingview.com/'; tradingView.target='_blank'; tradingView.rel='noopener';
  attribution.append(tradingView);
  chartHost.after(attribution);
  let chart = null, series = null, chartRows = [], levelRows = [], savedCsv = [], chartMode = 'live', chartLibrary = false;
  let interval = '15m', quoteData = {}, calendarEvents = [], macroData = null;
  let syncStamp = null, syncFailures = 0, news = null;
  try { chartMode = localStorage.getItem('sd-chart-mode') === 'csv' ? 'csv' : 'live'; } catch {}
  function recordSync(stamp, failed = false) {
    if (stamp && (!syncStamp || Date.parse(stamp) > Date.parse(syncStamp))) syncStamp = stamp;
    if (failed) syncFailures++;
    $('syncTime').textContent = 'Last synced (IST) ' + (syncStamp ? ist(syncStamp) : '—');
    $('syncBadge').replaceChildren(pill(syncFailures ? 'error' : 'live', syncFailures ? 'Some feeds unavailable' : 'Sync complete'));
  }
  function showChartStatus(status, source, stamp) {
    $('chartStatus').replaceChildren(pill(status, status === 'cached' ? 'Cached' : undefined));
    if (source) $('chartStatus').append(el('small', '', ' ' + source + (stamp ? ' · ' + ist(stamp) : '')));
  }
  function renderChart(rows) {
    chartRows = rows;
    if (!chartLibrary || !window.LightweightCharts || !rows.length) {
      chartBox.style.display = 'none'; chartHost.style.display = rows.length ? '' : 'none';
      if (rows.length) fallbackCandles(rows);
      return;
    }
    chartBox.style.display = 'block';
    chartHost.style.display = 'none';
    const dark = document.documentElement.dataset.theme === 'dark';
    const options = {layout: {background: {type: 'solid', color: dark ? '#121824' : '#ffffff'},
      textColor: dark ? '#cbd5e1' : '#475569', attributionLogo: true},
      grid: {vertLines: {color: dark ? '#243044' : '#e2e8f0'}, horzLines: {color: dark ? '#243044' : '#e2e8f0'}},
      timeScale: {timeVisible: true, secondsVisible: false}, width: chartBox.clientWidth, height: chartBox.clientHeight};
    if (!chart) {
      chart = LightweightCharts.createChart(chartBox, options);
      series = chart.addSeries(LightweightCharts.CandlestickSeries, {
        upColor: '#168369', downColor: '#c44b46', borderVisible: false,
        wickUpColor: '#168369', wickDownColor: '#c44b46'
      });
      new ResizeObserver(() => {
        if (chartBox.clientWidth && chartBox.clientHeight) chart.resize(chartBox.clientWidth, chartBox.clientHeight);
      }).observe(chartBox);
    } else chart.applyOptions(options);
    const unique = new Map(rows.map(r => [Math.floor(r.time), r]));
    series.setData([...unique.values()].sort((a,b) => a.time-b.time).map(r => ({
      time: Math.floor(r.time), open: r.open, high: r.high, low: r.low, close: r.close
    })));
    chart.timeScale().fitContent();
  }
  function fallbackCandles(rows) {
    const ns='http://www.w3.org/2000/svg', a=rows.slice(-100);
    chartHost.replaceChildren();
    chartHost.setAttribute('viewBox','0 0 600 190');
    const low=Math.min(...a.map(r=>r.low)), high=Math.max(...a.map(r=>r.high)), span=high-low||1;
    const y=v=>12+(high-v)/span*150, dx=515/a.length;
    function shape(tag, attrs, text) {
      const n=document.createElementNS(ns,tag);
      Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));
      if(text!=null)n.textContent=text;
      chartHost.append(n);
    }
    for(let i=0;i<4;i++){
      const yy=12+i*50;
      shape('line',{x1:8,x2:525,y1:yy,y2:yy,stroke:'#dce1e7'});
      shape('text',{x:529,y:yy+4,fill:'#586575','font-size':11},num(high-(yy-12)/150*span));
    }
    a.forEach((r,i)=>{
      const x=8+(i+.5)*dx, color=r.close>=r.open?'#168369':'#c44b46';
      shape('line',{x1:x,x2:x,y1:y(r.high),y2:y(r.low),style:'stroke:'+color});
      shape('rect',{x:x-dx*.32,y:Math.min(y(r.open),y(r.close)),width:dx*.64,
        height:Math.max(1,Math.abs(y(r.open)-y(r.close))),fill:color});
    });
    shape('text',{x:8,y:182,fill:'#586575','font-size':11},ist(a[0].time*1000)+' · basic chart');
  }
  function loadLibrary() {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/lightweight-charts@5.0.8/dist/lightweight-charts.standalone.production.js';
    script.onload = () => { chartLibrary = !!window.LightweightCharts; renderChart(chartRows); };
    script.onerror = () => { $('chartStatus').append(el('small', '', ' · Basic chart fallback')); };
    document.head.append(script);
  }
  window.addEventListener('desk-theme', () => { if (chartRows.length) renderChart(chartRows); });
  const zoneFormatters = new Map();
  function parts(time, zone) {
    if (!zoneFormatters.has(zone)) zoneFormatters.set(zone, new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }));
    return Object.fromEntries(zoneFormatters.get(zone).formatToParts(new Date(time*1000)).map(p => [p.type, p.value]));
  }
  const dateKey = p => p.year + '-' + p.month + '-' + p.day;
  function shiftDate(date, days) {
    const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0,10);
  }
  function tradeDate(time) {
    const p = parts(time, 'America/New_York');
    return +p.hour >= 17 ? shiftDate(dateKey(p), 1) : dateKey(p);
  }
  function monday(date) {
    const d = new Date(date + 'T12:00:00Z');
    return shiftDate(date, -((d.getUTCDay() + 6) % 7));
  }
  function range(rows) {
    return rows.reduce((a,r) => ({high: Math.max(a.high,r.high), low: Math.min(a.low,r.low)}),
      {high: -Infinity, low: Infinity});
  }
  function levelDisplay(rows) {
    if (!rows.length) {
      const body=$('levelRows'); body.replaceChildren();
      ['PDH / PDL','Asian high / low','London high / low','Weekly open'].forEach(name=>{
        const tr=el('tr'); [name,'—','—'].forEach(v=>tr.append(el('td','',v))); body.append(tr);
      });
      return;
    }
    const ordered = [...rows].sort((a,b) => a.time-b.time);
    const today = tradeDate(Date.now()/1000);
    const previous = [...new Set(ordered.map(r => tradeDate(r.time)))].filter(d => d < today).sort().at(-1);
    const week = monday(today);
    const weekly = ordered.find(r => tradeDate(r.time) === week);
    const firstWeek = weekly && parts(weekly.time, 'America/New_York');
    const weeklyOpen = firstWeek && dateKey(firstWeek) === shiftDate(week,-1) &&
      +firstWeek.hour === 17 && +firstWeek.minute <= 15 ? weekly.open : null;
    const levels = [];
    if (previous) levels.push(['PDH / PDL · ' + previous, range(ordered.filter(r => tradeDate(r.time) === previous))]);
    for (const [label, zone, start, end] of [
      ['Asian · Tokyo 09–15', 'Asia/Tokyo', 540, 900],
      ['London · 08–16:30', 'Europe/London', 480, 990]
    ]) {
      const byDay = new Map();
      ordered.forEach(r => {
        const p = parts(r.time, zone), m = +p.hour*60 + +p.minute, d = dateKey(p);
        if (m >= start && m < end) {
          if (!byDay.has(d)) byDay.set(d, []);
          byDay.get(d).push(r);
        }
      });
      const date = [...byDay.keys()].sort().at(-1);
      levels.push([label + (date ? ' · ' + date : ''), range(byDay.get(date) || [])]);
    }
    const body = $('levelRows');
    body.replaceChildren();
    for (const [label, r] of levels) {
      const tr = el('tr');
      [label, num(r.high), num(r.low)].forEach(v => tr.append(el('td', '', v)));
      body.append(tr);
    }
    const tr = el('tr');
    ['Weekly open', num(weeklyOpen), ''].forEach(v => tr.append(el('td', '', v)));
    body.append(tr);
  }
  const overrides = {};
  try { Object.assign(overrides, JSON.parse(localStorage.getItem('sd-structure') || '{}')); } catch {}
  function structure(rows) {
    const host = $('structureRows'); host.replaceChildren();
    const labels = ['Auto', 'Bullish BOS', 'Bearish BOS', 'Range'];
    const controls = el('div', 'deskStructure');
    [['4H', 14400], ['1H', 3600], ['15M', 900]].forEach(([label, seconds]) => {
      const bins = new Map();
      [...rows].sort((a,b) => a.time-b.time).forEach(r => {
        const t = Math.floor(r.time/seconds)*seconds;
        if (!bins.has(t)) bins.set(t, {...r, time:t});
        else {
          const b = bins.get(t); b.high = Math.max(b.high,r.high);
          b.low = Math.min(b.low,r.low); b.close = r.close;
        }
      });
      const a = [...bins.values()].filter(r => r.time + seconds <= Date.now()/1000);
      let auto = 'No data';
      if (a.length >= 6) {
        const last = a.at(-1), prior = a.slice(-6,-1);
        auto = last.close > Math.max(...prior.map(r => r.high)) ? 'Bullish BOS' :
          last.close < Math.min(...prior.map(r => r.low)) ? 'Bearish BOS' : 'Range';
      }
      const b = el('button', '', label + ' · ' + (overrides[label] || auto) + (overrides[label] ? ' (manual)' : ''));
      b.dataset.state = overrides[label] || auto;
      b.title = 'Click to cycle Auto, Bullish BOS, Bearish BOS and Range';
      b.onclick = () => {
        const index = labels.indexOf(overrides[label] || 'Auto');
        const next = labels[(index+1)%labels.length];
        if (next === 'Auto') delete overrides[label]; else overrides[label] = next;
        try { localStorage.setItem('sd-structure', JSON.stringify(overrides)); } catch {}
        structure(rows);
      };
      controls.append(b);
    });
    host.append(controls, el('p', 'deskNotice', 'Click a timeframe to override its status. Auto compares the last closed candle with the prior five highs and lows.'));
  }
  function applyRows(rows, levels, source, status, stamp) {
    levelRows = levels || rows;
    window.dispatchEvent(new CustomEvent('desk-gold-candles', {detail: {rows, levelRows}}));
    renderChart(rows); levelDisplay(levelRows); structure(levelRows);
    const last = rows.at(-1);
    const ranges = rows.slice(1).map((r,i) => Math.max(r.high-r.low, Math.abs(r.high-rows[i].close), Math.abs(r.low-rows[i].close)));
    const atr = ranges.length >= 14 ? ranges.slice(-14).reduce((a,b) => a+b, 0)/14 : null;
    const metrics = $('priceMetrics'); metrics.replaceChildren();
    [['Last close', last ? num(last.close) : '—', last ? ist(last.time*1000) : 'No candle'],
      ['ATR · 14 bars', num(atr), 'Simple average of true range']].forEach(([label,value,sub]) => {
      const card = el('div','metric'); card.append(el('small','',label),el('b','',value),el('small','',sub)); metrics.append(card);
    });
    showChartStatus(status, source, stamp);
  }
  async function loadCandles(refresh = false) {
    if (chartMode === 'csv') return;
    try {
      const [current, levels] = await Promise.all([
        api('/api/candles?symbol=XAUUSD&interval=' + interval, refresh),
        api('/api/candles?symbol=XAUUSD&interval=15m', refresh)
      ]);
      if (chartMode === 'csv') return;
      if (!current.data?.rows?.length) throw Error();
      applyRows(current.data.rows, levels.data?.rows || [], current.data.source + ' ' + current.data.symbol,
        current.status, current.syncedAt);
      recordSync(current.syncedAt, current.status === 'stale');
    } catch {
      if (savedCsv.length && !chartRows.length) {
        applyRows(savedCsv,savedCsv,'Saved CSV fallback','cached',null);
      } else {
      showChartStatus('error', 'Feed unavailable. Import CSV or retry.');
      }
      recordSync(null, true);
    }
  }
  $('chartInterval').onchange = () => { interval = $('chartInterval').value; loadCandles(); };
  $('useLive').onclick = () => {
    chartMode = 'live'; try { localStorage.setItem('sd-chart-mode', 'live'); } catch {}
    loadCandles(true);
  };
  window.addEventListener('desk-csv-import', e => {
    chartMode = 'csv'; try { localStorage.setItem('sd-chart-mode', 'csv'); } catch {}
    applyRows(e.detail, e.detail, 'CSV import', 'cached', null);
  });
  window.addEventListener('desk-saved-csv', e => {
    savedCsv=e.detail;
    if (chartMode === 'csv') applyRows(e.detail, e.detail, 'Saved CSV', 'cached', null);
    else if (!chartRows.length && $('chartStatus').textContent.includes('Error')) {
      applyRows(savedCsv,savedCsv,'Saved CSV fallback','cached',null);
    }
  });
  function renderQuotes(data) {
    const host = $('quoteGrid'); host.replaceChildren();
    const names = {XAUUSD:'Gold', DXY:'DXY', US30:'US30', NASDAQ:'Nasdaq 100', OIL:'Crude oil'};
    for (const [key, label] of Object.entries(names)) {
      const item = data?.[key], q = item?.data, card = el('div', 'deskQuote');
      card.append(el('small', '', label), el('b', '', q ? num(q.price) : '—'));
      if (q) {
        const change = el('small', '', signed(q.changePct) + '% vs previous close');
        change.style.color = q.changePct >= 0 ? 'var(--status-live-text)' : 'var(--status-err-text)';
        card.append(change, el('small', '', q.symbol + ' · ' + q.source),
          el('small', '', q.time ? ist(q.time * 1000) : 'Time unavailable'));
      }
      card.append(pill(item?.status || 'error', item?.status === 'stale' ? 'Stale' :
        item?.status === 'cached' ? 'Cached' : undefined));
      host.append(card);
    }
  }
  async function loadQuotes(refresh = false) {
    try {
      const data = await api('/api/quotes', refresh); quoteData = data;
      renderQuotes(data);
      const stamps = Object.values(data).map(x => x.syncedAt).filter(Boolean).sort();
      const failed = Object.values(data).some(x => ['error', 'stale'].includes(x.status));
      recordSync(stamps.at(-1), failed);
      $('quoteStatus').replaceChildren(pill(failed ? 'error' : 'cached', failed ? 'Partial / unavailable' : 'Provider quotes'));
    } catch {
      $('quoteStatus').replaceChildren(pill('error'));
      recordSync(null, true);
    }
  }
  const macroExtra = el('div', 'deskSection');
  macroExtra.id = 'macroSignals';
  $('macroPanel').append(macroExtra);
  function renderMacro(data) {
    if (!data?.series) return;
    macroData = data;
    const s = data.series, ids = [
      ['10Y real yield','DFII10',true], ['2Y yield','DGS2',true],
      ['10Y yield','DGS10',true], ['Broad USD','DTWEXBGS',false]
    ];
    const grid = el('div', 'goldGrid');
    for (const [label, id, yieldRate] of ids) {
      const o = s[id], card = el('div', 'metric');
      card.append(el('small', '', label));
      card.append(el('b', '', Number.isFinite(o?.value) ? num(o.value, 3) + (yieldRate ? '%' : '') : '—'));
      if (Number.isFinite(o?.value) && Number.isFinite(o?.previous)) {
        const delta = yieldRate ? (o.value-o.previous)*100 : (o.value/o.previous-1)*100;
        card.append(el('small', '', signed(delta) + (yieldRate ? ' bps' : '%') + ' vs previous observation'));
        card.append(el('small', '', o.date));
      }
      const feed = data.feeds?.[id];
      card.append(pill(!o || o.error ? 'error' : o.stale ? 'stale' : 'cached',
        !o || o.error ? 'Error – retry' : o.stale ? 'Stale' : 'Daily observation'));
      grid.append(card);
    }
    macroExtra.replaceChildren(el('h3', '', 'Rates and dollar changes'), grid,
      el('p', 'deskNotice', 'FRED observations are daily and may lag markets. Changes compare the last two published observations.'));
    const hero = $('goldSignals'); hero.replaceChildren();
    for (const [label,id,yieldRate] of ids) {
      const o=s[id], c=el('div','metric');
      c.append(el('small','',label),el('b','',Number.isFinite(o?.value)?num(o.value,3)+(yieldRate?'%':''):'—'));
      if (Number.isFinite(o?.value) && Number.isFinite(o?.previous)) {
        const percent=100*(o.value/o.previous-1), bps=100*(o.value-o.previous);
        c.append(el('small','',yieldRate ? signed(bps)+' bps · '+signed(percent)+'%' : signed(percent)+'%'),
          el('small','',o.date+' · last observation'));
      }
      c.append(pill(!o || o.error ? 'error' : 'cached', !o || o.error ? 'Error – retry' : o.stale ? 'Stale' : 'Cached (Daily)'));
      hero.append(c);
    }
    const fresh = id => {
      const o = s[id];
      return Number.isFinite(o?.value) && Number.isFinite(o?.previous) && !o.stale &&
        Date.now() - Date.parse(o.date) < 5*86400000;
    };
    let bias = 'Mixed / Range', score = '—';
    if (fresh('DTWEXBGS') && fresh('DFII10')) {
      const signs = ['DTWEXBGS','DFII10'].map(id => Math.sign(s[id].previous-s[id].value));
      score = String(signs.reduce((a,b) => a+b, 0)) + ' / 2';
      if (signs.every(x => x > 0)) bias = 'Bullish Lean';
      if (signs.every(x => x < 0)) bias = 'Bearish Lean';
    } else bias = 'Mixed / Range · stale or missing';
    $('goldBias').textContent = bias + ' · score ' + score;
    $('biasExplain').textContent = 'Macro bias score runs from −2 to +2 using changes in Broad USD and 10Y real yield. Falling readings add one point each.';
    const stamps = Object.values(data.feeds || {}).map(x => x.syncedIST).filter(Boolean);
    if (data.fetchedAt) recordSync(data.fetchedAt, data.status === 'stale' || data.status === 'error');
    else recordSync(null, true);
  }
  window.addEventListener('gold-macro', e => renderMacro(e.detail));
  if (window.deskMacroData) renderMacro(window.deskMacroData);
  const releasePattern = /consumer price|cpi|pce|personal consumption|producer price|ppi|non.?farm|payroll|fomc|fed interest rate|federal funds/i;
  let nextNews = null;
  const releasePanel = el('section', 'panel');
  releasePanel.innerHTML = '<div class="eyebrow">US releases</div><h2>Inflation, jobs & Fed calendar</h2><p class="deskNotice">Consensus, previous and actual values are provided by the calendar feed when available.</p><div style="overflow:auto"><table class="deskTable"><thead><tr><th>Release · IST</th><th>Forecast</th><th>Previous</th><th>Actual</th></tr></thead><tbody id="releaseRows"></tbody></table></div>';
  pages.fed.append(releasePanel);
  const clockGrid = el('div', 'deskClockGrid');
  clockGrid.innerHTML = '<div><small>London open</small><b id="londonCount">—</b></div><div><small>NY open · 09:30 ET</small><b id="nyCount">—</b></div><div><small>Next red-folder USD news</small><b id="newsCount">—</b></div>';
  document.querySelector('header').after(clockGrid);
  function nextWeekdayOpen(zone, hour, minute) {
    const now = Date.now();
    for (let d=0; d<9; d++) {
      const probe = now + d*86400000;
      const p = parts(probe/1000, zone);
      const day = dateKey(p);
      const weekday = new Date(day+'T12:00:00Z').getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      const base = Date.parse(day+'T00:00:00Z') + (hour*60+minute)*60000;
      let t = base;
      for (let i=0; i<3; i++) {
        const q = parts(t/1000, zone);
        const shown = Date.parse(dateKey(q)+'T00:00:00Z') + (+q.hour*60 + +q.minute)*60000;
        t += base-shown;
      }
      if (t > now) return t;
    }
    return null;
  }
  function countdown(ms) {
    if (ms == null || ms <= 0) return '—';
    const seconds = Math.ceil(ms/1000), h = Math.floor(seconds/3600), m = Math.floor(seconds%3600/60);
    return h + 'h ' + String(m).padStart(2,'0') + 'm ' + String(seconds%60).padStart(2,'0') + 's';
  }
  function tick() {
    const now = Date.now();
    $('localDate').textContent = new Date(now).toLocaleDateString('en-GB', {timeZone:'Asia/Kolkata', weekday:'short', month:'short', day:'numeric'});
    $('localTime').textContent = new Date(now).toLocaleTimeString('en-GB', {timeZone:'Asia/Kolkata', hourCycle:'h23'}) + ' IST';
    $('londonCount').textContent = countdown(nextWeekdayOpen('Europe/London',8,0) - now);
    $('nyCount').textContent = countdown(nextWeekdayOpen('America/New_York',9,30) - now);
    const upcoming = calendarEvents.filter(e => e.country === 'USD' && e.impact === 'High' && Date.parse(e.date) > now)
      .sort((a,b) => Date.parse(a.date)-Date.parse(b.date))[0];
    nextNews = upcoming || null;
    $('newsCount').textContent = upcoming ? countdown(Date.parse(upcoming.date)-now) : '—';
    if (upcoming) $('newsCountdown').textContent = upcoming.title + ' · ' + ist(upcoming.date) + ' · ' + countdown(Date.parse(upcoming.date)-now);
  }
  async function loadReleases(refresh = false) {
    try {
      const result = await api('/api/calendar?week=thisweek', refresh);
      calendarEvents = result.events || [];
      if ($('week').value === 'thisweek') {
        calendarData = calendarEvents;
        renderCalendar();
        $('calendarStatus').textContent = result.status === 'error' ? '● Error – retry' :
          '● ' + (result.status === 'stale' ? 'Stale' : 'Cached') + ' · ' + (result.syncedIST || 'Forex Factory');
      }
      const rows = calendarEvents.filter(e => e.country === 'USD' && releasePattern.test(e.title))
        .sort((a,b) => Date.parse(a.date)-Date.parse(b.date));
      const host = $('releaseRows'); host.replaceChildren();
      for (const r of rows) {
        const tr = el('tr');
        [r.title+' · '+ist(r.date), r.forecast || '—', r.previous || '—', r.actual || '—']
          .forEach(v => tr.append(el('td','',v)));
        host.append(tr);
      }
      if (!rows.length) {
        const tr = el('tr'); const td = el('td','','No matching releases in the current feed.');
        td.colSpan = 4; tr.append(td); host.append(tr);
      }
      if (!calendarEvents.some(e => e.country === 'USD' && e.impact === 'High' && Date.parse(e.date)>Date.now())) {
        try {
          const nextWeek=await api('/api/calendar?week=nextweek',refresh);
          calendarEvents=calendarEvents.concat(nextWeek.events || []);
        } catch {}
      }
      recordSync(result.fetchedAt, ['error','stale'].includes(result.status));
      tick();
    } catch { recordSync(null, true); }
  }
  const correlation = el('section', 'panel');
  correlation.innerHTML = '<div class="deskLine"><div><div class="eyebrow">Cross asset</div><h2>DXY vs XAU/USD correlation</h2></div><span id="corrStatus"></span></div><div id="corrValue" class="deskNotice">Waiting for aligned hourly prices.</div><p class="deskNotice">Pearson correlation of up to 48 aligned hourly returns. A changing relationship does not predict the next move.</p>';
  pages.macro.append(correlation);
  async function loadCorrelation(refresh = false) {
    try {
      const result = await api('/api/correlation', refresh);
      const d = result.data;
      $('corrValue').textContent = d ? 'Correlation ' + num(d.r, 3) + ' · ' + d.count + ' returns · ' +
        d.gold + ' / ' + d.dollar + ' · ' + ist(d.lastTime * 1000) : 'Aligned hourly data unavailable.';
      $('corrStatus').replaceChildren(pill(result.status, result.status === 'stale' ? 'Stale' : result.status === 'cached' ? 'Cached' : undefined));
    } catch { $('corrStatus').replaceChildren(pill('error')); }
  }
  const planButton = el('button', 'deskPrimary', 'Save Pre-Trade Plan');
  const planMessage = el('p', 'deskNotice');
  planMessage.setAttribute('role', 'status');
  $('bearInvalid').closest('.fields').after(planButton, planMessage);
  function brief() {
    const levels = [...$('levelRows').querySelectorAll('tr')].map(r =>
      [...r.cells].map(c => c.textContent).filter(Boolean).join(' / ')).join('\n');
    return {
      time: new Date().toISOString(), bias: $('goldBias').textContent,
      levels, news: nextNews ? nextNews.title + ' · ' + ist(nextNews.date) : 'No upcoming high impact USD event in loaded week',
      bullTrigger: $('bullTrigger').value, bullInvalid: $('bullInvalid').value,
      bearTrigger: $('bearTrigger').value, bearInvalid: $('bearInvalid').value,
      structure: $('structureRows').querySelector('.deskStructure')?.textContent || '—'
    };
  }
  planButton.onclick = () => {
    const plan = brief();
    window.dispatchEvent(new CustomEvent('desk-save-plan', {detail: plan}));
    planMessage.textContent = 'Saving plan to Journal…';
  };
  window.addEventListener('desk-plan-saved', e => {
    planMessage.textContent = e.detail ? 'Pre-trade plan saved in Journal.' : 'Could not save plan. Check browser storage.';
  });
  $('copyBrief').onclick = async () => {
    const b = brief();
    const text = ['REX ANALYZER · ' + ist(Date.now()), 'Gold macro bias · ' + b.bias,
      'Structure · ' + b.structure, 'Key levels\n' + (b.levels || 'Unavailable'), 'Next news · ' + b.news,
      'Bullish trigger · ' + (b.bullTrigger || '—'), 'Bullish invalidation · ' + (b.bullInvalid || '—'),
      'Bearish trigger · ' + (b.bearTrigger || '—'), 'Bearish invalidation · ' + (b.bearInvalid || '—')].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('copyBrief').textContent = 'Copied';
      setTimeout(() => $('copyBrief').textContent = 'Copy Pre-Market Brief', 2000);
    } catch {
      const box = el('textarea'); box.value = text; box.readOnly = true;
      const dialog = el('dialog'); dialog.append(el('h3','','Copy pre-market brief'), box);
      const close = el('button','','Close'); close.onclick = () => dialog.close();
      dialog.append(close); dialog.onclose = () => dialog.remove(); document.body.append(dialog);
      dialog.showModal(); box.select();
    }
  };
  const sizing = el('section', 'panel');
  sizing.innerHTML = '<div class="eyebrow">Risk sizing</div><h2>Position size calculator</h2>'+
    '<p class="deskNotice">USD account. Confirm the contract value, price increment and minimum lot step with your broker before using a size.</p>'+
    '<div class="fields" style="margin-top:12px">'+
    '<label class="field">Instrument<select id="sizeInstrument"><option>XAUUSD</option><option>US30</option><option>Nasdaq</option><option>Crude Oil</option></select></label>'+
    '<label class="field">Account balance (USD)<input id="sizeBalance" type="number" min="0" step="any"></label>'+
    '<label class="field">Risk %<input id="sizeRisk" type="number" min="0" max="100" step="any"></label>'+
    '<label class="field">Direction<select id="sizeSide"><option>Long</option><option>Short</option></select></label>'+
    '<label class="field">Entry price<input id="sizeEntry" type="number" step="any"></label>'+
    '<label class="field">Stop distance (points / pips)<input id="sizeDistance" type="number" min="0" step="any"></label>'+
    '<label class="field">Price units per point / pip<input id="sizeUnit" type="number" min="0" step="any"></label>'+
    '<label class="field">USD per 1.0 price move / lot<input id="sizeValue" type="number" min="0" step="any"></label>'+
    '<label class="field">Lot step<input id="sizeStep" type="number" min="0" step="any"></label></div>'+
    '<label class="check"><input id="sizeConfirm" type="checkbox">I checked these contract specifications with my broker</label>'+
    '<div id="sizeOutput" class="goldGrid"></div><p class="deskNotice">Presets are illustrative and editable. Size rounds down to the lot step. Fees, spread and slippage can increase loss.</p>';
  pages.risk.prepend(sizing);
  const presets = {
    XAUUSD: {unit:0.01, value:100, step:0.01}, US30:{unit:1, value:1, step:0.01},
    Nasdaq:{unit:1, value:1, step:0.01}, 'Crude Oil':{unit:0.01, value:1000, step:0.01}
  };
  const sizeIds = ['sizeInstrument','sizeBalance','sizeRisk','sizeSide','sizeEntry','sizeDistance','sizeUnit','sizeValue','sizeStep','sizeConfirm'];
  function setPreset() {
    const p = presets[$('sizeInstrument').value];
    $('sizeUnit').value = p.unit; $('sizeValue').value = p.value; $('sizeStep').value = p.step;
    $('sizeConfirm').checked = false;
  }
  function sizeCalculate() {
    const b = +$('sizeBalance').value, r = +$('sizeRisk').value, entry = +$('sizeEntry').value;
    const dist = +$('sizeDistance').value * +$('sizeUnit').value, value = +$('sizeValue').value, step = +$('sizeStep').value;
    const host = $('sizeOutput'); host.replaceChildren();
    if (!($('sizeConfirm').checked && b>0 && r>0 && r<=100 && entry>0 && dist>0 && value>0 && step>0)) {
      host.append(el('p','deskNotice','Enter valid values and confirm broker specifications.'));
      return;
    }
    const budget = b*r/100, lots = Math.floor(budget/(dist*value)/step + 1e-10)*step;
    const stop = entry + ($('sizeSide').value === 'Long' ? -dist : dist);
    const values = [['Lot size',num(lots,8)], ['Risk budget','$'+num(budget)], ['Estimated risk','$'+num(lots*dist*value)], ['Stop price',num(stop,5)]];
    values.forEach(([label,value]) => {const c=el('div','metric');c.append(el('small','',label),el('b','',value));host.append(c);});
  }
  $('sizeBalance').value = $('balance').value; $('sizeRisk').value = $('risk').value;
  setPreset();
  try {
    const saved = JSON.parse(localStorage.getItem('sd-size') || '{}');
    sizeIds.forEach(id => {if (saved[id] != null) {if (id === 'sizeConfirm') $(id).checked = saved[id]; else $(id).value = saved[id];}});
  } catch {}
  sizeIds.forEach(id => $(id).addEventListener('input', () => {
    if (id === 'sizeInstrument') setPreset();
    if (['sizeUnit','sizeValue','sizeStep'].includes(id)) $('sizeConfirm').checked = false;
    try {localStorage.setItem('sd-size', JSON.stringify(Object.fromEntries(sizeIds.map(k => [k, k === 'sizeConfirm' ? $(k).checked : $(k).value]))));} catch {}
    sizeCalculate();
  }));
  sizeCalculate();
  function refreshAll(force = false) {
    syncFailures = 0;
    $('syncBadge').replaceChildren(pill('cached','Syncing'));
    $('syncAll').disabled = true;
    const jobs = [loadQuotes(force), loadCandles(force), loadReleases(force), loadCorrelation(force)];
    if (force && typeof load === 'function') jobs.push(load(true));
    Promise.allSettled(jobs).then(() => {
      $('syncAll').disabled = false;
      $('syncBadge').replaceChildren(pill(syncFailures ? 'error' : 'live',
        syncFailures ? 'Some feeds unavailable' : 'Sync complete'));
    });
  }
  $('syncAll').onclick = () => refreshAll(true);
  renderChart([]); showChartStatus('cached','Waiting for provider'); structure([]); levelDisplay([]);
  loadLibrary(); refreshAll();
  tick(); setInterval(tick, 1000);
  setInterval(() => refreshAll(), 90000);
})();
