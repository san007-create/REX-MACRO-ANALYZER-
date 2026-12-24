(() => {
  'use strict';
  const page = document.getElementById('page-journey');
  if (!page) return;
  document.getElementById('tab-journey').textContent = 'My Journey';
  const make = (tag, cls = '', text = '') => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  };
  const usd = n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  const signed = n => n > 0 ? '+' + usd(n) : usd(n);
  const number = v => {
    if (v == null || String(v).trim() === '' || String(v).trim() === '-') return null;
    const n = Number(String(v).replace(/[^0-9.+-]/g, ''));
    return Number.isFinite(n) ? n : null;
  };
  function stamp(value) {
    const m = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})$/);
    return m ? Date.UTC(+m[3], +m[1]-1, +m[2], +m[4], +m[5]) : null;
  }
  const day = t => t == null ? 'Unknown' : new Date(t).toISOString().slice(0,10);
  let accounts = [], trades = [], reviews = {}, source = '', filter = {}, currentPage = 0, view = 'Overview', db;
  const pageSize = 25;
  const shell = make('section','panel journeyIntro');
  const heading = make('div','journeyHeading');
  const intro = make('div');
  intro.append(make('div','eyebrow','Trading journal'), make('h2','','My Journey'),
    make('p','muted','Explore your closed trades, review patterns and attach chart screenshots.'));
  const photo = make('img','journeyPhoto');
  photo.src = './icon-192.png'; photo.alt = 'Rex Analyzer profile';
  heading.append(photo, intro); shell.append(heading);
  const actions = make('div','journeyActions');
  const importButton = make('button','','Import history');
  const exportButton = make('button','','Export private backup');
  const file = make('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  actions.append(importButton, exportButton, file);
  const status = make('p','deskNotice'); status.setAttribute('role','status');
  shell.append(actions, status);
  const subnav=make('nav','journeyNav'); subnav.setAttribute('aria-label','My Journey sections');
  shell.append(subnav);
  function navigation() {
    subnav.replaceChildren();
    ['Overview','Analytics','History','Posts'].forEach(name=>{
      const b=make('button','',name); b.setAttribute('aria-current',view===name?'page':'false');
      b.onclick=()=>{view=name;currentPage=0;render();}; subnav.append(b);
    });
  }
  const content = make('div','journeyContent');
  page.append(shell, content);

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('rex-journey',1);
      req.onupgradeneeded = () => req.result.createObjectStore('state');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function store(value) {
    if (!db) return Promise.reject(Error('Browser storage unavailable'));
    return new Promise((resolve,reject) => {
      const tx = db.transaction('state','readwrite');
      tx.objectStore('state').put(value,'journey');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  function read() {
    return new Promise((resolve,reject) => {
      const req = db.transaction('state').objectStore('state').get('journey');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function save() {
    try { await store({accounts,reviews}); status.textContent = 'Saved on this device · ' + source; }
    catch { status.textContent = 'Could not save in browser storage. Export a backup to keep your changes.'; }
  }
  function validAccounts(a) {
    return Array.isArray(a) && a.length > 0 && a.every(x =>
      x && x.accountId != null && Array.isArray(x.trades) &&
      x.trades.every(t => t && typeof t.symbol === 'string' && number(t.profit) != null));
  }
  function setData(a, r, label) {
    if (!validAccounts(a)) throw Error('Invalid history format');
    accounts = a; reviews = r && typeof r === 'object' && !Array.isArray(r) ? r : {};
    source = label;
    trades = accounts.flatMap(account => account.trades.map((t,i) => ({
      ...t, id:String(account.accountId) + ':' + i, account:String(account.accountId),
      pnl:number(t.profit), size:number(t.lots), opened:stamp(t.openDate), closed:stamp(t.closeDate)
    })));
    filter = {}; currentPage = 0; render();
  }
  function stats(rows) {
    const wins = rows.filter(t => t.pnl > 0), losses = rows.filter(t => t.pnl < 0);
    const positive = wins.reduce((s,t) => s+t.pnl,0), negative = losses.reduce((s,t) => s-t.pnl,0);
    return {wins:wins.length, losses:losses.length, positive, negative, net:positive-negative,
      rate:rows.length ? wins.length/rows.length*100 : 0, pf:negative ? positive/negative : null};
  }
  function drawdown(rows) {
    let balance=0, peak=0, max=0, streak=0, longest=0;
    [...rows].sort((a,b)=>(a.closed||0)-(b.closed||0) || a.id.localeCompare(b.id,undefined,{numeric:true}))
      .forEach(t=>{balance+=t.pnl;peak=Math.max(peak,balance);max=Math.max(max,peak-balance);
        streak=t.pnl<0?streak+1:0;longest=Math.max(longest,streak);});
    return {max,longest};
  }
  function metric(label,value,kind='') {
    const box = make('div','journeyMetric ' + kind);
    box.append(make('small','',label),make('b','',value)); return box;
  }
  function section(title,caption='') {
    const box = make('section','panel journeySection');
    box.append(make('h3','',title));
    if (caption) box.append(make('p','deskNotice',caption));
    return box;
  }
  function table(headers, rows) {
    const wrap = make('div','journeyTableWrap'), tbl = make('table','deskTable');
    const head = tbl.createTHead().insertRow();
    headers.forEach(h => head.append(make('th','',h)));
    const body = tbl.createTBody();
    rows.forEach(cells => {
      const tr = body.insertRow();
      cells.forEach(cell => { const td = tr.insertCell(); if (cell instanceof Node) td.append(cell); else td.textContent = String(cell); });
    });
    wrap.append(tbl); return wrap;
  }
  function choice(label,key,values) {
    const wrap = make('label','field',label), select = make('select');
    const all = make('option','','All'); all.value = ''; select.append(all);
    values.forEach(([v,label]) => {const o = make('option','',label); o.value = v; select.append(o);});
    select.value = filter[key] || '';
    select.onchange = () => {filter[key] = select.value; currentPage = 0; render();};
    wrap.append(select); return wrap;
  }
  function chart(rows) {
    const byDay = new Map();
    rows.forEach(t => {const d = day(t.closed); if (d !== 'Unknown') byDay.set(d,(byDay.get(d)||0)+t.pnl);});
    let running = 0;
    const points = [...byDay].sort(([a],[b]) => a.localeCompare(b)).map(([d,v]) => [d,running += v]);
    if (!points.length) return make('p','muted','No dated trades in this selection.');
    const vals = [0,...points.map(p => p[1])], min = Math.min(...vals), max = Math.max(...vals);
    const y = v => 15 + (max-v)/(max-min || 1)*155;
    const x = i => 12 + i/(vals.length-1 || 1)*676;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 700 190'); svg.setAttribute('class','journeyChart');
    svg.setAttribute('role','img'); svg.setAttribute('aria-label','Cumulative displayed profit by closing day');
    const baseline = document.createElementNS(ns,'line');
    Object.entries({x1:12,x2:688,y1:y(0),y2:y(0),stroke:'currentColor','stroke-opacity':'.25','stroke-dasharray':'5 4'}).forEach(([k,v]) => baseline.setAttribute(k,v));
    const line = document.createElementNS(ns,'polyline');
    line.setAttribute('points',vals.map((v,i) => x(i)+','+y(v)).join(' '));
    line.setAttribute('fill','none'); line.setAttribute('stroke','var(--text-accent)'); line.setAttribute('stroke-width','3');
    svg.append(baseline,line);
    const wrap = make('div');
    wrap.append(svg,make('p','deskNotice',points[0][0]+' → '+points.at(-1)[0]+' · Final '+signed(running)+' · Range '+usd(min)+' to '+usd(max)));
    return wrap;
  }
  function edge(rows) {
    const s = stats(rows);
    return {...s, n:rows.length, mean:rows.length ? s.net/rows.length : 0,
      avgWin:s.wins ? s.positive/s.wins : 0, avgLoss:s.losses ? s.negative/s.losses : 0};
  }
  function groups(rows, keyOf, order) {
    const map = new Map();
    rows.forEach(t => {const k = keyOf(t); if (k == null) return; if (!map.has(k)) map.set(k,[]); map.get(k).push(t);});
    return [...map].map(([name,list]) => ({name, ...edge(list), dd:drawdown(list).max}))
      .sort((a,b) => order ? order.indexOf(a.name)-order.indexOf(b.name) : b.net-a.net);
  }
  const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const holds = ['Under 5 min','5 to 30 min','30 min to 2 h','2 to 8 h','Over 8 h'];
  const hours = ['00:00–03:59','04:00–07:59','08:00–11:59','12:00–15:59','16:00–19:59','20:00–23:59'];
  function holdOf(t) {
    if (t.opened == null || t.closed == null || t.closed < t.opened) return null;
    const m = (t.closed-t.opened)/60000;
    return holds[m < 5 ? 0 : m < 30 ? 1 : m < 120 ? 2 : m < 480 ? 3 : 4];
  }
  function analytics(rows) {
    const all = edge(rows);
    const top = section('Your edge','Based on the displayed Profit column for the trades selected above. Accounts of different sizes are added together.');
    const cards = make('div','journeyMetrics');
    cards.append(metric('Trades',String(all.n)), metric('Win rate',all.rate.toFixed(1)+'%'),
      metric('Expectancy per trade',signed(all.mean),all.mean >= 0 ? 'positive' : 'negative'),
      metric('Profit factor',all.pf == null ? '—' : all.pf.toFixed(2)),
      metric('Average win',usd(all.avgWin)), metric('Average loss',usd(all.avgLoss)),
      metric('Max closed drawdown',usd(drawdown(rows).max)), metric('Longest losing streak',String(drawdown(rows).longest)));
    top.append(cards); content.append(top);
    const breakdown = (title, list, caption) => {
      const box = section(title,caption);
      box.append(table(['Group','Trades','Win rate','Net','Per trade','Profit factor','Drawdown'],
        list.map(g => [g.name + (g.n < 30 ? ' (small sample)' : ''), g.n, g.rate.toFixed(1)+'%', signed(g.net), signed(g.mean),
          g.pf == null ? '—' : g.pf.toFixed(2), usd(g.dd)])));
      content.append(box);
    };
    breakdown('By instrument', groups(rows,t => t.symbol));
    breakdown('By direction', groups(rows,t => t.side));
    breakdown('By holding time', groups(rows,holdOf,holds));
    breakdown('By weekday opened', groups(rows,t => t.opened == null ? null : weekdays[new Date(t.opened).getUTCDay()],weekdays));
    breakdown('By hour opened', groups(rows,t => t.opened == null ? null : hours[Math.floor(new Date(t.opened).getUTCHours()/4)],hours),
      'Hours are as shown in your broker history. Its time zone is unknown, so these are not labelled as sessions.');
  }
  let postData, postLoad, postQuery = '', postPage = 0, postKind = 'All';
  const postsPerPage = 12;
  function renderPosts() {
    const panel = section('Trading posts', 'Your Instagram trading charts, market notes and reels.');
    content.append(panel);
    if (!postData) {
      panel.append(make('p','deskNotice','Loading posts…'));
      if (!postLoad) postLoad = fetch(new URL('journey-posts.json?v=7', document.baseURI)).then(r => {
        if (!r.ok) throw Error('HTTP '+r.status);
        return r.json();
      }).then(data => {
        if (!Array.isArray(data)) throw Error('Invalid posts');
        postData = data;
        if (view === 'Posts') render();
      }).catch(error => {
        postLoad = null;
        if (view !== 'Posts') return;
        panel.replaceChildren(make('h2','','Trading posts'),make('p','deskNotice','Posts could not be loaded. '+error.message));
        const retry = make('button','','Retry'); retry.onclick = () => render(); panel.append(retry);
      });
      return;
    }
    const controls = make('div','journeyActions');
    const search = make('input'); search.type = 'search'; search.placeholder = 'Search posts';
    search.setAttribute('aria-label','Search trading posts'); search.value = postQuery;
    const kind = make('select'); kind.setAttribute('aria-label','Post type');
    ['All','Post','Reel','Highlight'].forEach(value => {
      const option = make('option','',value); option.value = value; kind.append(option);
    });
    kind.value = postKind;
    controls.append(search,kind); panel.append(controls);
    const results = make('div','journeyPostResults'); panel.append(results);
    function draw() {
      results.replaceChildren();
      const query = postQuery.trim().toLowerCase();
      const rows = postData.filter(p => (postKind === 'All' || p.kind === postKind.toLowerCase()) &&
        (!query || [p.title,p.caption,p.date].join(' ').toLowerCase().includes(query)));
      const pages = Math.max(1, Math.ceil(rows.length / postsPerPage));
      postPage = Math.min(postPage,pages-1);
      const nav = make('div','journeyActions');
      const prev = make('button','','Previous'), next = make('button','','Next');
      prev.disabled = postPage === 0; next.disabled = postPage >= pages-1;
      prev.onclick = () => {postPage--; draw(); panel.scrollIntoView({block:'start'});};
      next.onclick = () => {postPage++; draw(); panel.scrollIntoView({block:'start'});};
      nav.append(prev,make('small','',rows.length+' posts · Page '+(postPage+1)+' of '+pages),next);
      const grid = make('div','journeyPostGrid');
      rows.slice(postPage*postsPerPage,(postPage+1)*postsPerPage).forEach(p => {
        const card = make('article','journeyPostCard');
        const images = Array.isArray(p.images) ? p.images : [];
        if (images.length) {
          let index = 0;
          const img = make('img','journeyPostImage'); img.loading = 'lazy'; img.alt = p.title;
          const update = () => {img.src = images[index]; count.textContent = (index+1)+' / '+images.length;};
          const count = make('small');
          card.append(img);
          if (images.length > 1) {
            const pager = make('div','journeyActions');
            const back = make('button','','‹'), forward = make('button','','›');
            back.setAttribute('aria-label','Previous image'); forward.setAttribute('aria-label','Next image');
            back.onclick = () => {index = (index+images.length-1)%images.length; update();};
            forward.onclick = () => {index = (index+1)%images.length; update();};
            pager.append(back,count,forward); card.append(pager);
          }
          update();
        }
        card.append(make('small','journeyPostMeta',p.kind.toUpperCase()+' · '+(p.date || 'Instagram')),
          make('h3','',p.title),make('p','journeyPostCaption',p.caption || ''));
        const link = make('a','',p.kind === 'reel' ? 'Watch on Instagram ↗' : p.kind === 'highlight' ? 'Open highlight on Instagram ↗' : 'View original ↗');
        link.href = p.source; link.target = '_blank'; link.rel = 'noopener noreferrer'; card.append(link);
        grid.append(card);
      });
      results.append(nav,grid);
      if (!rows.length) results.append(make('p','deskNotice','No matching posts.'));
    }
    search.oninput = () => {postQuery = search.value; postPage = 0; draw();};
    kind.onchange = () => {postKind = kind.value; postPage = 0; draw();};
    draw();
  }
  function render() {
    navigation();
    content.replaceChildren();
    exportButton.disabled = !accounts.length;
    if (view === 'Posts') { renderPosts(); return; }
    if (!accounts.length) {
      content.append(make('section','panel','Import your FundingPips history.json to explore your trades. The local desktop app loads the collected history automatically.'));
      return;
    }
    const controls = section('Explore history','Filter every chart and table by account, instrument, direction or closing dates.');
    const fields = make('div','journeyFilters');
    fields.append(choice('Account','account',accounts.map(a => [String(a.accountId),'#'+a.accountId])),
      choice('Instrument','symbol',[...new Set(trades.map(t => t.symbol))].sort().map(s => [s,s])),
      choice('Direction','side',[['Buy','Buy'],['Sell','Sell']]));
    for (const [key,label] of [['from','Closed from'],['to','Closed through']]) {
      const wrap = make('label','field',label), input = make('input');
      input.type = 'date'; input.value = filter[key] || '';
      input.onchange = () => {filter[key] = input.value; currentPage = 0; render();};
      wrap.append(input); fields.append(wrap);
    }
    const reset = make('button','','Clear filters'); reset.onclick = () => {filter = {}; currentPage = 0; render();};
    controls.append(fields,reset); content.append(controls);
    const rows = trades.filter(t => (!filter.account || t.account === filter.account) &&
      (!filter.symbol || t.symbol === filter.symbol) && (!filter.side || t.side === filter.side) &&
      (!filter.from || day(t.closed) >= filter.from) && (!filter.to || day(t.closed) <= filter.to));
    if (view === 'Analytics') {
      if (rows.length) analytics(rows); else content.append(make('p','muted','No trades match these filters.'));
      return;
    }
    if (view==='History') {
      const list = section('Trade history','All imported closed trades. Select Review to see details, add notes or attach a screenshot.');
      const ordered = [...rows].sort((a,b) => (b.closed||0)-(a.closed||0));
      const nav = make('div','journeyActions');
      const prev = make('button','','Previous'), next = make('button','','Next');
      prev.disabled = currentPage === 0; next.disabled = (currentPage+1)*pageSize >= ordered.length;
      prev.onclick = () => {currentPage--;render();list.scrollIntoView({block:'start'});};
      next.onclick = () => {currentPage++;render();document.querySelector('.journeyContent .journeySection:nth-child(2)')?.scrollIntoView({block:'start'});};
      nav.append(prev,make('small','',ordered.length ? (currentPage*pageSize+1)+'–'+Math.min((currentPage+1)*pageSize,ordered.length)+' of '+ordered.length.toLocaleString('en-US') : 'No trades'),next);
      list.append(nav,table(['Opened','Closed','Account','Symbol','Side','Lots','Entry','Exit','P&L','Commission','Review'],ordered.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(t=>{
        const b=make('button','',reviews[t.id]?.note||reviews[t.id]?.image?'Edit review':'Review');
        b.onclick=()=>review(t);
        return [t.openDate,t.closeDate,'#'+t.account,t.symbol,t.side,t.lots,t.open,t.close,signed(t.pnl),t.commission,b];
      })));
      content.append(list); return;
    }
    const s = stats(rows), days = new Set(rows.map(t => t.account+'|'+day(t.closed))).size;
    const summary = section('Performance overview','Uses displayed Profit values. Commission is recorded separately in the trade details.');
    const grid = make('div','journeyMetrics');
    grid.append(metric('Closed trades',rows.length.toLocaleString('en-US')),metric('Net P&L',signed(s.net),s.net<0?'negative':'positive'),
      metric('Win rate',s.rate.toFixed(2)+'%'),metric('Profit factor',s.pf == null?'—':s.pf.toFixed(2)),
      metric('Wins / losses',s.wins+' / '+s.losses),metric('Trades / active account-day',days?(rows.length/days).toFixed(2):'—'),
      metric('Gross wins',usd(s.positive)),metric('Gross losses',usd(-s.negative)),metric('Displayed size total',rows.reduce((n,t) => n+(t.size||0),0).toLocaleString('en-US',{maximumFractionDigits:2})));
    summary.append(grid,make('p','deskNotice','Size units differ by instrument. Totals across symbols do not measure comparable exposure.'));
    content.append(summary);
    const patterns = section('Trading patterns','Historical comparisons for review. Groups can differ in market conditions, size and account mix.');
    const goldRows = rows.filter(t => t.symbol === 'XAUUSD');
    if (goldRows.length) {
      patterns.append(make('h3','','Gold by direction'),
        table(['Direction','Trades','Win rate','P&L','Profit factor'],
          ['Buy','Sell'].map(side => {
            const ts=goldRows.filter(t=>t.side===side), z=stats(ts);
            return [side,ts.length,z.rate.toFixed(2)+'%',signed(z.net),z.pf==null?'—':z.pf.toFixed(2)];
          })));
      const years = new Map();
      goldRows.forEach(t => {
        const key=day(t.closed).slice(0,4)+' '+t.side;
        if (!years.has(key)) years.set(key,[]);
        years.get(key).push(t);
      });
      patterns.append(table(['Year / direction','Trades','P&L'],[...years].sort(([a],[b])=>a.localeCompare(b))
        .map(([k,ts])=>[k,ts.length,signed(stats(ts).net)])));
      const sizes=new Map();
      goldRows.forEach(t=>{const k=t.size==null?'Unknown':t.size<=0.01?'≤0.01':t.size<=0.05?'0.01–0.05':
        t.size<=0.1?'0.05–0.10':t.size<=0.25?'0.10–0.25':t.size<=0.5?'0.25–0.50':t.size<=1?'0.50–1.00':'>1.00';
        if(!sizes.has(k)) sizes.set(k,[]);sizes.get(k).push(t);});
      patterns.append(make('h3','','Gold by displayed lot size'),table(['Lots','Trades','P&L'],
        [...sizes].map(([k,ts])=>[k,ts.length,signed(stats(ts).net)])));
    }
    const durationBands = ['Under 1 min','1–<5 min','5–<15 min','15–<60 min','1–<4 hours','4+ hours','Unknown'];
    const durations = new Map(durationBands.map(k=>[k,[]]));
    rows.forEach(t=>{
      const m=t.opened==null||t.closed==null ? null : (t.closed-t.opened)/60000;
      const k=m==null||m<0?'Unknown':m<1?durationBands[0]:m<5?durationBands[1]:m<15?durationBands[2]:m<60?durationBands[3]:m<240?durationBands[4]:durationBands[5];
      durations.get(k).push(t);
    });
    patterns.append(make('h3','','Holding time'),table(['Duration','Trades','P&L'],
      [...durations].filter(([,ts])=>ts.length).map(([k,ts])=>[k,ts.length,signed(stats(ts).net)])),
      make('p','deskNotice','Holding time is known after exit. Longer holds can include trades that were already profitable.'));
    const accountDays=new Map();
    rows.forEach(t=>{const k=t.account+'|'+day(t.closed);if(!accountDays.has(k))accountDays.set(k,[]);accountDays.get(k).push(t);});
    const frequency = new Map(['1–3','4–10','11–20','21+'].map(k=>[k,[]]));
    accountDays.forEach(ts=>frequency.get(ts.length<=3?'1–3':ts.length<=10?'4–10':ts.length<=20?'11–20':'21+').push(...ts));
    patterns.append(make('h3','','Trade frequency'),table(['Closes / account-day','Trades','P&L'],
      [...frequency].map(([k,ts])=>[k,ts.length,signed(stats(ts).net)])));
    content.append(patterns);
    const equity = section('Cumulative closed P&L','Combined account results by closing date. This excludes open equity and does not represent cash received.');
    equity.append(chart(rows)); content.append(equity);
    const group = (key) => {
      const map = new Map();
      rows.forEach(t => {const k = key(t); if (!map.has(k)) map.set(k,[]); map.get(k).push(t);});
      return [...map].map(([k,ts]) => [k,ts,stats(ts)]);
    };
    const bySymbol = section('By instrument');
    bySymbol.append(table(['Instrument','Trades','Win rate','P&L','Size'],group(t => t.symbol).sort((a,b) => b[1].length-a[1].length)
      .map(([k,ts,z]) => [k,ts.length,z.rate.toFixed(1)+'%',signed(z.net),ts.reduce((n,t) => n+(t.size||0),0).toFixed(2)])));
    content.append(bySymbol);
    const byAccount = section('Account results');
    byAccount.append(table(['Account','Trades','Win rate','P&L','Max realized drawdown','Longest loss streak'],group(t => t.account).sort((a,b) => b[2].net-a[2].net)
      .map(([k,ts,z]) => {const b=make('button','', '#'+k), dd=drawdown(ts); b.onclick=()=>{filter.account=k;currentPage=0;render();page.scrollIntoView();}; return [b,ts.length,z.rate.toFixed(1)+'%',signed(z.net),usd(dd.max),dd.longest];})),
      make('p','deskNotice','Drawdown uses cumulative closed Profit only. Close-time ties use trade order. Open equity and account resets are excluded.'));
    content.append(byAccount);
    const daily = section('Daily results','Dates follow the source display. Its time zone was not provided.');
    const dailyRows=group(t => day(t.closed)).sort((a,b) => b[0].localeCompare(a[0]))
      .map(([k,ts,z]) => [k,ts.length,signed(z.net)]);
    daily.append(table(['Close date','Trades','P&L'],dailyRows.slice(0,14)));
    if(dailyRows.length>14){
      const more=make('details'), label=make('summary','','Show all '+dailyRows.length+' dates');
      more.append(label,table(['Close date','Trades','P&L'],dailyRows.slice(14))); daily.append(more);
    }
    content.append(daily);
    const list = section('Trade review','Open a trade to add a review or chart screenshot.');
    const ordered = [...rows].sort((a,b) => (b.closed||0)-(a.closed||0));
    const nav = make('div','journeyActions');
    const prev = make('button','','Previous'), next = make('button','','Next');
    prev.disabled = currentPage === 0; next.disabled = (currentPage+1)*pageSize >= ordered.length;
    prev.onclick = () => {currentPage--;render();}; next.onclick = () => {currentPage++;render();};
    nav.append(prev,make('small','',ordered.length ? (currentPage*pageSize+1)+'–'+Math.min((currentPage+1)*pageSize,ordered.length)+' of '+ordered.length : 'No trades'),next);
    list.append(nav,table(['Closed','Account','Symbol','Side','Size','P&L','Review'],ordered.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(t => {
      const b = make('button','',reviews[t.id]?.note || reviews[t.id]?.image ? 'Edit review' : 'Review');
      b.onclick = () => review(t); return [t.closeDate,'#'+t.account,t.symbol,t.side,t.lots,signed(t.pnl),b];
    })));
    content.append(list);
    const extremes = section('Best and worst trades','Select a trade to review its chart and add lessons.');
    const ranked = [...rows].sort((a,b) => a.pnl-b.pnl);
    const unique = [...new Map([...ranked.slice(0,5),...ranked.slice(-5).reverse()].map(t => [t.id,t])).values()];
    extremes.append(table(['Symbol','Closed','P&L','Review'],unique.map(t => {
      const b=make('button','','Open'); b.onclick=()=>review(t); return [t.symbol,t.closeDate,signed(t.pnl),b];
    })));
    content.append(extremes);
    const pictures=rows.filter(t=>reviews[t.id]?.image);
    const gallery=section('Screenshot gallery','Your attached trade charts appear here.');
    if (!pictures.length) gallery.append(make('p','deskNotice','Open a trade and attach a chart screenshot to start your gallery.'));
    else {
      const grid=make('div','journeyGallery');
      pictures.forEach(t=>{
        const b=make('button'), img=make('img'); img.src=reviews[t.id].image; img.alt='Chart for '+t.symbol;
        b.append(img,make('small','',t.symbol+' · '+signed(t.pnl))); b.onclick=()=>review(t); grid.append(b);
      });
      gallery.append(grid);
    }
    content.append(gallery);
  }
  function review(t) {
    const dialog = make('dialog','journeyDialog');
    const saved = reviews[t.id] || {};
    dialog.append(make('h3','',t.symbol+' · '+t.side+' · '+signed(t.pnl)),
      make('p','deskNotice','Account #'+t.account+' · '+t.openDate+' → '+t.closeDate),
      make('p','deskNotice','Entry '+t.open+' · Close '+t.close+' · SL '+(t.sl||'—')+' · TP '+(t.tp||'—')+' · Commission '+(t.commission||'—')));
    const label = make('label','field','Lessons and notes'), note = make('textarea');
    note.rows = 5; note.value = saved.note || ''; label.append(note); dialog.append(label);
    const imageLabel = make('label','field','Chart screenshot'), input = make('input');
    input.type = 'file'; input.accept = 'image/*'; imageLabel.append(input); dialog.append(imageLabel);
    let image = saved.image || '';
    const preview = make('img','journeyPreview'); preview.alt = 'Trade screenshot'; preview.hidden = !image;
    if (image) preview.src = image;
    const message = make('p','deskNotice'); message.setAttribute('role','status');
    input.onchange = () => {
      const f = input.files[0]; if (!f) return;
      if (!f.type.startsWith('image/') || f.size > 5*1024*1024) {message.textContent='Choose an image under 5 MB.'; return;}
      const reader = new FileReader();
      reader.onload = () => {image=String(reader.result); preview.src=image; preview.hidden=false; message.textContent='';};
      reader.onerror = () => {message.textContent='Could not read image.';};
      reader.readAsDataURL(f);
    };
    const buttons = make('div','journeyActions');
    const remove=make('button','','Remove image'), cancel=make('button','','Cancel'), saveButton=make('button','deskPrimary','Save review');
    remove.onclick=()=>{image='';preview.removeAttribute('src');preview.hidden=true;input.value='';};
    cancel.onclick=()=>dialog.close();
    saveButton.onclick=async()=>{reviews[t.id]={note:note.value,image};await save();dialog.close();render();};
    buttons.append(remove,cancel,saveButton); dialog.append(preview,message,buttons);
    dialog.onclose=()=>dialog.remove(); document.body.append(dialog); dialog.showModal();
  }
  importButton.onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files[0]; if (!f) return;
    try {
      const data=JSON.parse(await f.text()), a=Array.isArray(data)?data:data.accounts;
      if (!validAccounts(a)) throw Error();
      if (accounts.length && !confirm('Replace the current history and reviews with this file? Export a backup first if needed.')) return;
      setData(a,Array.isArray(data)?{}:data.reviews,'Imported file'); await save();
    } catch {status.textContent='Could not import. Choose a valid history.json or Rex Journey backup.';}
    finally {file.value='';}
  };
  exportButton.onclick=()=>{
    const blob=new Blob([JSON.stringify({version:1,accounts,reviews})],{type:'application/json'});
    const url=URL.createObjectURL(blob), a=make('a'); a.href=url; a.download='rex-journey-private.json';
    a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const logo = document.querySelector('.rexLogo');
  if (logo) {
    const link=make('a','journeyLogoLink'); link.href='#journey'; link.setAttribute('aria-label','Open My Journey'); link.title='Open My Journey';
    logo.replaceWith(link); link.append(logo);
    link.onclick=e=>{e.preventDefault();document.getElementById('tab-journey').click();};
  }
  async function init() {
    render();
    try {db=await openDB(); const saved=await read(); if (saved && validAccounts(saved.accounts)) {
      setData(saved.accounts,saved.reviews,'Saved on this device'); status.textContent=source; return;
    }} catch {status.textContent='Browser storage is unavailable.';}
    try {
      const response=await fetch('/api/local-journey');
      if (!response.ok) return;
      const data=await response.json();
      if (data.available && validAccounts(data.accounts)) {
        setData(data.accounts,{},'FundingPips history'); status.textContent=source+' · '+trades.length+' trades';
      }
    } catch {}
  }
  init();
})();
