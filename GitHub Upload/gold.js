(() => {
'use strict';
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:d}):'—';
const tile=(name,value,sub='',cls='')=>'<div class="metric"><small>'+esc(name)+'</small><b class="'+cls+'">'+esc(value)+'</b><small>'+esc(sub)+'</small></div>';
const localTime=d=>{const t=new Date(d);return new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,16)};
function openStore(){return new Promise((resolve,reject)=>{const r=indexedDB.open('session-desk-gold',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function readStore(key){const db=await openStore();return new Promise((resolve,reject)=>{const tx=db.transaction('data','readonly'),r=tx.objectStore('data').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close()})}
async function writeStore(key,value){const db=await openStore();return new Promise((resolve,reject)=>{const tx=db.transaction('data','readwrite');tx.objectStore('data').put(value,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};tx.onabort=()=>reject(tx.error)})}
el('goldOverview').innerHTML=
'<div class="goldWrap">'+
'<section class="panel"><div class="goldTop"><div><div class="eyebrow">XAU/USD · Market overview</div><h2>Gold market briefing</h2></div><span id="goldBias" class="goldTag">Waiting for data</span></div>'+
'<p class="note" id="biasExplain">Macro signals are based on published observations.</p>'+
'<div class="goldGrid" id="goldSignals"></div><ul class="goldList" id="goldReasons"></ul>'+
'<div class="goldActions"><button id="showDollar">Show DXY market quote</button></div><div id="dxyWidget"></div>'+
'<p class="goldSmall">Simple directional estimate from changes in the broad dollar index and US 10 year real yield. Both falling supports a bullish estimate, both rising a bearish estimate. Mixed or stale signals are inconclusive. Daily observations can lag intraday prices.</p>'+
'<div class="sources"><a href="https://fred.stlouisfed.org/series/DFII10" target="_blank" rel="noopener">Real yield source ↗</a><a href="https://fred.stlouisfed.org/series/DTWEXBGS" target="_blank" rel="noopener">Broad dollar index ↗</a><a href="https://www.ice.com/products/194/US-Dollar-Index-Futures" target="_blank" rel="noopener">ICE dollar index ↗</a></div></section>'+
'<div class="goldSplit"><section class="panel"><div class="eyebrow">Price action</div><h2>Gold chart & session levels</h2>'+
'<p class="note">Import broker candles to calculate levels and structure. The latest imported close is shown.</p>'+
'<div class="goldActions"><button id="showGoldLive">Show TradingView gold chart</button></div><div id="goldLive"></div>'+
'<div class="goldGrid" id="priceMetrics" style="grid-template-columns:repeat(2,1fr)"></div><svg id="goldChart" class="goldChart" viewBox="0 0 600 190" role="img" aria-label="Imported gold closing prices"></svg>'+
'<label class="field">Import CSV candles<input id="candleFile" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values"></label>'+
'<p class="goldSmall" id="candleStatus" role="status">Use timestamp,open,high,low,close columns. Timestamps must include a UTC offset or Z.</p>'+
'<details><summary>CSV format</summary><p class="goldSmall">Example header and row</p><pre style="overflow:auto;font-size:12px">timestamp,open,high,low,close\n2026-12-21T09:00:00Z,2600,2603,2599,2602</pre><p class="goldSmall">Use one minute or five minute bars for session levels and 15 minute structure. Data stays on this device. Import replaces the previous candle set.</p></details>'+
'<div class="goldScroll"><table class="goldTable"><thead><tr><th>Level</th><th>High</th><th>Low</th></tr></thead><tbody id="levelRows"></tbody></table></div>'+
'</section>'+
'<section class="panel"><div class="eyebrow">Preparation</div><h2>Structure & scenarios</h2><div id="structureRows"></div><div class="divider"></div>'+
'<h3>Next high impact event</h3><p id="newsCountdown" class="note">Waiting for calendar data.</p>'+
'<div class="divider"></div><h3>Trade scenarios</h3><p class="note">Use these fields to plan both outcomes before your session.</p>'+
'<div class="fields" style="grid-template-columns:1fr;margin-top:10px">'+
'<label class="field">Bullish trigger<input id="bullTrigger" placeholder="Level and confirmation"></label>'+
'<label class="field">Bullish invalidation<input id="bullInvalid" placeholder="What would invalidate it?"></label>'+
'<label class="field">Bearish trigger<input id="bearTrigger" placeholder="Level and confirmation"></label>'+
'<label class="field">Bearish invalidation<input id="bearInvalid" placeholder="What would invalidate it?"></label></div></section></div></div>';
const mountedWidgets=new Map();
function mountTradingView(host,src,config,height){
 const target=el(host);if(target.firstChild)return;
 mountedWidgets.set(host,{src,config,height});
 const theme=document.documentElement.dataset.theme==='dark'?'dark':'light';
 config={...config};
 if('theme' in config)config.theme=theme;
 if('colorTheme' in config)config.colorTheme=theme;
 target.style.cssText='height:'+height+'px;margin-top:10px;overflow:hidden;border-radius:10px';
 const wrap=document.createElement('div');wrap.className='tradingview-widget-container';wrap.style.cssText='height:100%;width:100%';
 const widget=document.createElement('div');widget.className='tradingview-widget-container__widget';widget.style.cssText='height:calc(100% - 24px);width:100%';
 const attribution=document.createElement('div');attribution.className='goldSmall';attribution.innerHTML='<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView ↗</a>';
 const script=document.createElement('script');script.src='https://s3.tradingview.com/external-embedding/'+src;script.async=true;script.textContent=JSON.stringify(config);wrap.append(widget,attribution,script);target.append(wrap);
}
window.addEventListener('desk-theme',()=>{
 [...mountedWidgets.entries()].forEach(([host,{src,config,height}])=>{
   el(host).replaceChildren();mountTradingView(host,src,config,height);
 });
});
el('showGoldLive').onclick=()=>{mountTradingView('goldLive','embed-widget-advanced-chart.js',{autosize:true,symbol:'OANDA:XAUUSD',interval:'15',timezone:'Etc/UTC',theme:'light',style:'1',locale:'en',allow_symbol_change:true,save_image:false,hide_volume:true},400);el('showGoldLive').hidden=true};
el('showDollar').onclick=()=>{mountTradingView('dxyWidget','embed-widget-symbol-info.js',{symbol:'TVC:DXY',width:'100%',locale:'en',colorTheme:'light',isTransparent:true},180);el('showDollar').hidden=true};
let candles=[],levelCandles=null;
window.addEventListener('desk-gold-candles',e=>{
 const convert=rows=>(rows||[]).map(r=>({t:r.time*1000,o:r.open,h:r.high,l:r.low,c:r.close}));
 candles=convert(e.detail.rows);levelCandles=convert(e.detail.levelRows||e.detail.rows);renderPrices();
});
function renderMacro(){
 const s=window.goldMacro||{},now=Date.now(),maxAge=5*86400000;
 const fresh=o=>o&&Number.isFinite(o.value)&&Number.isFinite(o.previous)&&now-Date.parse(o.date)<=maxAge&&now>=Date.parse(o.date)-86400000;
 const specs=[['Broad USD index','DTWEXBGS',''],['US 10Y real yield','DFII10','%'],['US 2Y yield','DGS2','%'],['US 10Y yield','DGS10','%']];
 el('goldSignals').innerHTML=specs.map(([name,id,unit])=>{const o=s[id];if(!o||!Number.isFinite(o.value))return tile(name,'—','Unavailable');const delta=Number.isFinite(o.previous)?o.value-o.previous:null;const change=delta==null?'':(delta>=0?'+':'')+fmt(delta,3)+(unit?' pp':'');return tile(name,fmt(o.value,3)+unit,o.date+' · '+change+(fresh(o)?'':' · stale'))}).join('');
 const reasons=[],dirs=[];
 [['DTWEXBGS','Broad US dollar'],['DFII10','US 10Y real yield']].forEach(([id,label])=>{const o=s[id];if(!fresh(o)){reasons.push(label+' has no recent comparison.');return}const delta=o.value-o.previous;dirs.push(Math.sign(delta));reasons.push(label+' '+(delta>0?'rose':delta<0?'fell':'was unchanged')+' from '+fmt(o.previous,3)+' to '+fmt(o.value,3)+' on '+o.date+'.')});
 let bias=dirs.length<2?'Insufficient data':dirs.every(d=>d<0)?'Bullish macro':dirs.every(d=>d>0)?'Bearish macro':'Mixed / neutral';
 el('goldBias').textContent=bias;el('goldBias').style.color=bias==='Bullish macro'?'var(--accent)':'var(--amber)';
 el('biasExplain').textContent='Macro estimate from the dollar and real yields. The broad dollar index is a different measure from DXY.';
 el('goldReasons').innerHTML=reasons.map(t=>'<li>'+esc(t)+'</li>').join('')+'<li>News, risk appetite and other demand can override these signals.</li>';
}
window.addEventListener('gold-macro',renderMacro);renderMacro();
const scenarioIds=['bullTrigger','bullInvalid','bearTrigger','bearInvalid'];
try{const v=JSON.parse(localStorage.getItem('sd-scenarios')||'{}');scenarioIds.forEach(id=>el(id).value=v[id]||'')}catch{}
scenarioIds.forEach(id=>el(id).oninput=()=>{try{localStorage.setItem('sd-scenarios',JSON.stringify(Object.fromEntries(scenarioIds.map(k=>[k,el(k).value]))))}catch{}});
function csvLine(line,sep){let out=[],v='',quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(c===sep&&!quoted){out.push(v.trim());v=''}else v+=c}out.push(v.trim());return out}
function parseCandles(text){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim());if(lines.length<2)throw Error('The file needs a header and candle rows.');
 const sep=lines[0].includes('\t')?'\t':',',head=csvLine(lines[0],sep).map(x=>x.toLowerCase().replace(/[<>]/g,''));
 const idx=['timestamp','open','high','low','close'].map(k=>head.indexOf(k));if(idx.includes(-1))throw Error('Required columns are timestamp, open, high, low and close.');
 const map=new Map();let rejected=0;
 lines.slice(1).forEach(line=>{const a=csvLine(line,sep),ts=a[idx[0]],t=Date.parse(ts),[o,h,l,c]=idx.slice(1).map(i=>a[i]!==''&&a[i]!=null?Number(a[i]):NaN);
 if(!/(Z|[+-]\d{2}:?\d{2})$/i.test(ts||'')||!Number.isFinite(t)||t>Date.now()+60000||![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||h<Math.max(o,c,l)||l>Math.min(o,c,h)){rejected++;return}
 map.set(t,{t,o,h,l,c})});
 const rows=[...map.values()].sort((a,b)=>a.t-b.t);if(!rows.length)throw Error('No valid candles. Check prices and timestamp offsets.');return {rows,rejected};
}
function aggregate(rows,minutes){const bins=new Map(),ms=minutes*60000;rows.forEach(b=>{const t=Math.floor(b.t/ms)*ms,a=bins.get(t);if(a){a.h=Math.max(a.h,b.h);a.l=Math.min(a.l,b.l);a.c=b.c;a.count++}else bins.set(t,{...b,t,count:1})});return [...bins.values()]}
const formatters=new Map();
function zoneParts(t,zone){if(!formatters.has(zone))formatters.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));return Object.fromEntries(formatters.get(zone).formatToParts(new Date(t)).map(p=>[p.type,p.value]))}
function dayKey(t,zone='America/New_York'){const p=zoneParts(t,zone);return p.year+'-'+p.month+'-'+p.day}
function range(rows){return rows.length?{h:rows.reduce((v,b)=>Math.max(v,b.h),-Infinity),l:rows.reduce((v,b)=>Math.min(v,b.l),Infinity)}:null}
function drawChart(rows){
 const svg=el('goldChart');svg.replaceChildren();const ns='http://www.w3.org/2000/svg';
 function add(tag,attrs,txt){const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(txt)e.textContent=txt;svg.append(e)}
 if(rows.length<2){add('text',{x:300,y:95,fill:'#586575','text-anchor':'middle','font-size':14},'Import candles to show the chart');return}
 const a=rows.slice(-120),lo=Math.min(...a.map(b=>b.c)),hi=Math.max(...a.map(b=>b.c)),span=hi-lo||1;
 for(let i=0;i<4;i++){const y=15+i*47;add('line',{x1:8,x2:525,y1:y,y2:y,stroke:'#dce1e7'});add('text',{x:530,y:y+4,fill:'#586575','font-size':11},fmt(hi-(y-15)/141*span,1))}
 const pts=a.map((b,i)=>(8+i/(a.length-1)*517)+','+(15+(hi-b.c)/span*141)).join(' ');
 add('polyline',{points:pts,fill:'none',stroke:'#2457a6','stroke-width':2.5,'stroke-linejoin':'round'});
 add('text',{x:8,y:181,fill:'#586575','font-size':11},new Date(a[0].t).toLocaleString());
}
function renderPrices(){
 const last=candles.at(-1);drawChart(candles);
 const bars15=aggregate(candles,15),tr=[];for(let i=1;i<bars15.length;i++){const b=bars15[i],p=bars15[i-1];tr.push(Math.max(b.h-b.l,Math.abs(b.h-p.c),Math.abs(b.l-p.c)))}
 const atr=tr.length>=14?tr.slice(-14).reduce((a,b)=>a+b,0)/14:null;
 el('priceMetrics').innerHTML=tile('Last close',last?fmt(last.c):'—',last?new Date(last.t).toLocaleString():'No candles')+tile('15m average range',atr==null?'—':fmt(atr),'14 bar simple ATR');
 let rows=[];const today=dayKey(Date.now()),days=[...new Set(candles.map(b=>dayKey(b.t)))].sort(),prior=days.filter(d=>d<today).at(-1);
 const weekStart=d=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()-((t.getUTCDay()+6)%7));return t.toISOString().slice(0,10)};
 const thisWeek=weekStart(today),weeks=[...new Set(days.map(weekStart))].filter(w=>w<thisWeek).sort(),priorWeek=weeks.at(-1);
 const levels=[['Previous available day',prior?candles.filter(b=>dayKey(b.t)===prior):[]],['Previous available week',priorWeek?candles.filter(b=>weekStart(dayKey(b.t))===priorWeek):[]]];
 [['Tokyo','Asia/Tokyo',540,900],['London','Europe/London',480,990],['New York','America/New_York',570,960]].forEach(([name,z,start,end])=>{
 const day=dayKey(Date.now(),z);levels.push([name+' today',candles.filter(b=>{const p=zoneParts(b.t,z),m=+p.hour*60 + +p.minute;return p.year+'-'+p.month+'-'+p.day===day&&m>=start&&m<end})])});
 el('levelRows').innerHTML=levels.map(([name,a])=>{const r=range(a);return '<tr><td>'+esc(name)+'</td><td>'+fmt(r?.h)+'</td><td>'+fmt(r?.l)+'</td></tr>'}).join('');
 el('structureRows').innerHTML=['4H','1H','15M'].map((label,i)=>{const a=aggregate(candles,[240,60,15][i]);let state='Insufficient data';if(a.length>=3){const [p,q]=a.slice(-3,-1);state=q.h>p.h&&q.l>p.l?'Higher highs and lows':q.h<p.h&&q.l<p.l?'Lower highs and lows':'Mixed structure'}return '<div class="check"><strong style="min-width:40px">'+label+'</strong><span>'+state+'</span></div>'}).join('')+
 '<p class="goldSmall">Structure compares the last two completed time buckets. Sparse imports can produce incomplete ranges.</p>';
}
el('candleFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>30000000)throw Error('Please use a CSV smaller than 30 MB.');const {rows,rejected}=parseCandles(await file.text());candles=rows;levelCandles=null;renderPrices();window.dispatchEvent(new CustomEvent('desk-csv-import',{detail:rows.map(r=>({time:r.t/1000,open:r.o,high:r.h,low:r.l,close:r.c}))}));el('candleStatus').textContent=rows.length+' candles loaded · '+rejected+' invalid rows skipped.';try{await writeStore('candles',rows)}catch{el('candleStatus').textContent+=' Storage unavailable, so this import lasts until refresh.'}}catch(err){el('candleStatus').textContent=err.message}e.target.value=''};
renderPrices();readStore('candles').then(v=>{if(Array.isArray(v)&&!candles.length){candles=v;renderPrices();window.dispatchEvent(new CustomEvent('desk-saved-csv',{detail:v.map(r=>({time:r.t/1000,open:r.o,high:r.h,low:r.l,close:r.c}))}));el('candleStatus').textContent=v.length+' saved candles loaded.'}}).catch(()=>{});
function updateNews(){
 const host=el('newsCountdown');if(typeof calendarData==='undefined'||!Array.isArray(calendarData)){host.textContent='Calendar unavailable. Check the weekly calendar.';return}
 const next=calendarData.filter(e=>e.impact==='High'&&['USD','All'].includes(e.country)&&Date.parse(e.date)>Date.now()).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))[0];
 if(!next){host.textContent='No upcoming USD high impact event in the selected week. Check next week if needed.';return}
 const mins=Math.max(0,Math.ceil((Date.parse(next.date)-Date.now())/60000));host.textContent=next.title+' · '+Math.floor(mins/60)+'h '+mins%60+'m remaining · '+new Date(next.date).toLocaleString(undefined,{timeZone:el('watchZone').value});
}
updateNews();setInterval(updateNews,15000);
const journal=document.createElement('section');journal.className='panel journalPanel';journal.id='tradeJournal';
journal.innerHTML=
'<div class="goldTop"><div><div class="eyebrow">Performance</div><h2>Trade journal</h2></div><button id="exportTrades">Export CSV</button></div>'+
'<p class="note">Record closed trades and review results by session and setup. Entries are stored in this browser.</p>'+
'<div class="goldGrid" id="journalStats"></div><div class="fields" style="margin-top:12px">'+
'<label class="field">Session filter<select id="journalSession"><option value="all">All sessions</option><option>Asian</option><option>London</option><option>New York</option></select></label>'+
'<label class="field">Setup filter<select id="journalSetup"><option value="all">All setups</option></select></label>'+
'<label class="field">Currency<select id="journalCurrency"><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option><option>AUD</option></select></label></div>'+
'<details id="tradeForm"><summary style="margin-top:14px">Add or edit a closed trade</summary>'+
'<div class="fields" style="margin-top:12px">'+
'<label class="field">Date and time<input id="tradeTime" type="datetime-local"></label>'+
'<label class="field">Session<select id="tradeSession"><option>Asian</option><option>London</option><option>New York</option></select></label>'+
'<label class="field">Setup<input id="tradeSetup" placeholder="e.g. London breakout"></label>'+
'<label class="field">Direction<select id="tradeSide"><option>Long</option><option>Short</option></select></label>'+
'<label class="field">Entry<input id="tradeEntry" type="number" step="any"></label>'+
'<label class="field">Stop<input id="tradeStop" type="number" step="any"></label>'+
'<label class="field">Exit<input id="tradeExit" type="number" step="any"></label>'+
'<label class="field">Initial risk (account currency)<input id="tradeRisk" type="number" min="0" step="any"></label>'+
'<label class="field">Net P&amp;L (account currency)<input id="tradePnl" type="number" step="any"></label>'+
'<label class="field">Currency<select id="tradeCurrency"><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option><option>AUD</option></select></label>'+
'<label class="field">Followed rules<select id="tradeRules"><option>Yes</option><option>No</option><option>Partly</option></select></label>'+
'<label class="field">Chart screenshot (optional)<input id="tradeImage" type="file" accept="image/*"></label></div>'+
'<label class="field" style="margin-top:10px">Notes<textarea id="tradeNotes" rows="3"></textarea></label>'+
'<div class="goldActions"><button id="saveTrade">Save trade</button><button id="cancelTrade">Clear form</button></div></details>'+
'<p class="goldSmall" id="journalMessage" role="status"></p>'+
'<div class="goldScroll"><table class="goldTable"><thead><tr><th>Date</th><th>Session / setup</th><th>Side</th><th>Net P&amp;L</th><th>R</th><th>Rules</th><th>Actions</th></tr></thead><tbody id="tradeRows"></tbody></table></div>'+
'<p class="goldSmall" style="margin-top:10px">Expectancy is mean R per trade. Drawdown uses cumulative closed trade P&amp;L in the selected currency and filters. Open positions and intratrade losses are excluded.</p>';
document.querySelector('footer').before(journal);
const planList=document.createElement('div');planList.className='deskSection';
const planHeading=document.createElement('h3');planHeading.textContent='Saved pre-trade plans';
journal.querySelector('#tradeForm').before(planHeading,planList);
let plans=[],plansReady=false;
function renderPlans(){
 planList.replaceChildren();
 if(!plans.length){const p=document.createElement('p');p.className='deskNotice';p.textContent='No saved plans yet. Save one from Structure & scenarios.';planList.append(p);return}
 plans.forEach(plan=>{
  const card=document.createElement('div');card.className='deskBox deskPlan';
  const title=document.createElement('strong');title.textContent=plan.bias+' · '+new Date(plan.time).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST';
  const body=document.createElement('p');body.textContent=['Structure · '+plan.structure,'Levels\n'+plan.levels,'News · '+plan.news,'Bullish trigger · '+(plan.bullTrigger||'—'),'Bullish invalidation · '+(plan.bullInvalid||'—'),'Bearish trigger · '+(plan.bearTrigger||'—'),'Bearish invalidation · '+(plan.bearInvalid||'—')].join('\n');
  const remove=document.createElement('button');remove.textContent='Remove';remove.onclick=async()=>{if(!confirm('Remove this saved plan?'))return;const next=plans.filter(p=>p.id!==plan.id);try{await writeStore('plans',next);plans=next;renderPlans()}catch{alert('Could not save changes.')}};
  card.append(title,body,remove);planList.append(card);
 });
}
const planStore=readStore('plans').then(v=>{plans=Array.isArray(v)?v:[];plansReady=true;renderPlans()}).catch(()=>{});
window.addEventListener('desk-save-plan',async e=>{
 try{await planStore;if(!plansReady)throw Error('Storage unavailable');const next=[{...e.detail,id:Date.now()+'-'+Math.random()},...plans];await writeStore('plans',next);plans=next;renderPlans();window.dispatchEvent(new CustomEvent('desk-plan-saved',{detail:true}))}
 catch{window.dispatchEvent(new CustomEvent('desk-plan-saved',{detail:false}))}
});
let trades=[],editing=null,oldImage=null,ready=false;
const tradeFields=['tradeTime','tradeSession','tradeSetup','tradeSide','tradeEntry','tradeStop','tradeExit','tradeRisk','tradePnl','tradeCurrency','tradeRules','tradeNotes'];
el('tradeTime').value=localTime(Date.now());el('journalCurrency').value=el('currency').value;el('tradeCurrency').value=el('currency').value;
function filtered(){return trades.filter(t=>t.currency===el('journalCurrency').value&&(el('journalSession').value==='all'||t.session===el('journalSession').value)&&(el('journalSetup').value==='all'||t.setup===el('journalSetup').value)).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time))}
function renderJournal(){
 const setup=el('journalSetup'),selected=setup.value;setup.replaceChildren(new Option('All setups','all'));[...new Set(trades.map(t=>t.setup))].sort().forEach(s=>setup.add(new Option(s,s)));setup.value=[...setup.options].some(o=>o.value===selected)?selected:'all';
 const list=filtered(),n=list.length,win=list.filter(t=>t.pnl>0).length,mean=n?list.reduce((a,t)=>a+t.pnl/t.risk,0)/n:null;
 let equity=0,peak=0,dd=0;list.forEach(t=>{equity+=t.pnl;peak=Math.max(peak,equity);dd=Math.max(dd,peak-equity)});
 const currency=el('journalCurrency').value,money=v=>new Intl.NumberFormat(undefined,{style:'currency',currency,maximumFractionDigits:2}).format(v);
 el('journalStats').innerHTML=tile('Closed trades',String(n))+tile('Win rate',n?fmt(win/n*100,1)+'%':'—')+tile('Expectancy',n?fmt(mean)+' R':'—')+tile('Realized drawdown',n?money(dd):'—');
 const host=el('tradeRows');host.replaceChildren();
 [...list].reverse().forEach(t=>{const row=document.createElement('tr');[new Date(t.time).toLocaleString(),t.session+' / '+t.setup,t.side,money(t.pnl),fmt(t.pnl/t.risk)+' R',t.rules].forEach(v=>{const td=document.createElement('td');td.textContent=v;row.append(td)});row.children[3].style.color=t.pnl>=0?'var(--accent)':'var(--amber)';const actions=document.createElement('td');
 const edit=document.createElement('button');edit.textContent='Edit';edit.onclick=()=>{editing=t.id;oldImage=t.image||null;const vals=[localTime(t.time),t.session,t.setup,t.side,t.entry,t.stop,t.exit,t.risk,t.pnl,t.currency,t.rules,t.notes];tradeFields.forEach((k,i)=>el(k).value=vals[i]??'');el('tradeImage').value='';el('tradeForm').open=true;el('tradeForm').scrollIntoView({block:'center'});if(oldImage){const img=document.createElement('img');img.src=oldImage;img.alt='Trade screenshot';img.style.cssText='max-width:240px;display:block;margin-top:8px';el('journalMessage').replaceChildren(img)}};
 const remove=document.createElement('button');remove.textContent='Delete';remove.style.marginLeft='5px';remove.onclick=async()=>{if(!confirm('Delete this trade from the journal?'))return;const next=trades.filter(x=>x.id!==t.id);try{await writeStore('trades',next);trades=next;if(editing===t.id)clearForm();renderJournal()}catch{el('journalMessage').textContent='Could not save changes to browser storage.'}};actions.append(edit,remove);
 if(t.image){const view=document.createElement('button');view.textContent='Image';view.style.marginLeft='5px';view.onclick=()=>{const dialog=document.createElement('dialog');dialog.style.cssText='background:#141d29;color:#e8eef7;border:1px solid #293546;border-radius:12px;max-width:90vw';const img=document.createElement('img');img.src=t.image;img.alt='Trade screenshot';img.style.cssText='max-width:80vw;max-height:70vh;display:block';const close=document.createElement('button');close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(img,close);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal()};actions.append(view)}
 row.append(actions);host.append(row)});
}
function clearForm(){editing=null;oldImage=null;tradeFields.forEach(k=>{const e=el(k);if(e.tagName==='SELECT')e.selectedIndex=0;else e.value=''});el('tradeTime').value=localTime(Date.now());el('tradeCurrency').value=el('journalCurrency').value;el('tradeImage').value='';el('journalMessage').textContent=''}
async function imageData(file){if(!file)return oldImage; if(file.size>12000000)throw Error('Choose an image under 12 MB.');const bitmap=await createImageBitmap(file);const ratio=Math.min(1,1100/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();return canvas.toDataURL('image/jpeg',0.78)}
el('saveTrade').onclick=async()=>{
 const get=k=>el(k).value,entry=Number(get('tradeEntry')),stop=Number(get('tradeStop')),exit=Number(get('tradeExit')),risk=Number(get('tradeRisk')),pnl=Number(get('tradePnl')),time=new Date(get('tradeTime'));
 if(!ready||!get('tradeTime')||!Number.isFinite(time.getTime())||!get('tradeSetup').trim()||['tradeEntry','tradeStop','tradeExit','tradeRisk','tradePnl'].some(k=>get(k)==='')||![entry,stop,exit,risk,pnl].every(Number.isFinite)||entry<=0||stop<=0||exit<=0||risk<=0){el('journalMessage').textContent='Enter a valid time, setup, prices, initial risk and net result.';return}
 try{el('saveTrade').disabled=true;const image=await imageData(el('tradeImage').files[0]);const t={id:editing||Date.now()+'-'+Math.random(),time:time.toISOString(),session:get('tradeSession'),setup:get('tradeSetup').trim(),side:get('tradeSide'),entry,stop,exit,risk,pnl,currency:get('tradeCurrency'),rules:get('tradeRules'),notes:get('tradeNotes'),image};const next=[...trades.filter(x=>x.id!==t.id),t];await writeStore('trades',next);trades=next;el('journalCurrency').value=t.currency;el('journalSession').value='all';el('journalSetup').value='all';clearForm();el('tradeForm').open=false;el('journalMessage').textContent='Trade saved.';renderJournal()}catch(err){el('journalMessage').textContent='Could not save trade. Check browser storage and image format.'}finally{el('saveTrade').disabled=false}
};
el('cancelTrade').onclick=clearForm;
['journalSession','journalSetup','journalCurrency'].forEach(k=>el(k).onchange=renderJournal);
el('exportTrades').onclick=()=>{const cols=['time','session','setup','side','entry','stop','exit','risk','pnl','currency','rules','notes'];const quote=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const csv=[cols.join(','),...filtered().map(t=>cols.map(k=>quote(t[k])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='gold-trades.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
renderJournal();readStore('trades').then(v=>{if(Array.isArray(v))trades=v;ready=true;renderJournal()}).catch(()=>{el('journalMessage').textContent='Browser storage is unavailable. Open the dashboard through Start Dashboard.cmd.'});
})();
