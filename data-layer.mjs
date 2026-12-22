import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root = path.dirname(fileURLToPath(import.meta.url));
const state = path.join(root, '.sessiondesk');
fs.mkdirSync(state, {recursive:true});
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    if (!line.includes('=') || line.trimStart().startsWith('#')) continue;
    const i = line.indexOf('='), key = line.slice(0,i).trim();
    const value = line.slice(i+1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}
const cacheFile = path.join(state, 'market-cache.json');
let saved = {};
try { saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch {}
const pending = new Map(), failures = new Map();
const ist = date => new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Kolkata', day:'2-digit', month:'short', year:'numeric',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23'
}).format(new Date(date)) + ' IST';
function envelope(data, stamp, status, message='') {
  return {data, status, syncedAt:stamp ? new Date(stamp).toISOString() : null,
    syncedIST:stamp ? ist(stamp) : null, message};
}
function persist() {
  try {
    const tmp = cacheFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(saved));
    fs.renameSync(tmp, cacheFile);
  } catch {}
}
async function cached(key, ttl, fetcher, refresh=false) {
  const old = saved[key], now = Date.now();
  if (!refresh && old && now-old.stamp < ttl) return envelope(old.data, old.stamp, 'cached');
  if (pending.has(key)) return pending.get(key);
  const failed = () => old ? envelope(old.data, old.stamp, 'stale', 'Provider unavailable; showing saved data.') :
    envelope(null, null, 'error', 'Provider unavailable or not configured.');
  if (!refresh && now-(failures.get(key)||0) < 30000) return failed();
  const task = (async () => {
    try {
      const value = await fetcher();
      if (value == null) throw Error('Empty feed');
      const stamp = Date.now();
      saved[key] = {stamp, data:value}; failures.delete(key); persist();
      return envelope(value, stamp, 'live');
    } catch {
      failures.set(key, Date.now());
      return failed();
    } finally { pending.delete(key); }
  })();
  pending.set(key, task);
  return task;
}
async function get(url, json=true) {
  const r = await fetch(url, {signal:AbortSignal.timeout(10000),
    headers:{'User-Agent':'SessionDesk/2.0', 'Accept':json?'application/json':'text/plain,*/*'}});
  if (!r.ok) throw Error('Provider unavailable');
  return json ? r.json() : r.text();
}
const query = o => new URLSearchParams(o).toString();
const FRED = ['DFEDTARL','DFEDTARU','CPIAUCSL','PCEPI','UNRATE','PAYEMS','DFII10','DGS2','DGS10','DTWEXBGS'];
async function fred(series) {
  let rows;
  if (process.env.FRED_API_KEY) {
    const q = query({series_id:series, api_key:process.env.FRED_API_KEY, file_type:'json', sort_order:'desc', limit:20});
    const result = await get('https://api.stlouisfed.org/fred/series/observations?' + q);
    rows = result.observations.filter(r => r.value !== '.').map(r => [r.date, Number(r.value)]);
  } else {
    const since = new Date(Date.now()-800*86400000).toISOString().slice(0,10);
    const csv = await get('https://fred.stlouisfed.org/graph/fredgraph.csv?' + query({id:series, cosd:since}), false);
    rows = csv.trim().split(/\r?\n/).slice(1).map(l => l.split(','))
      .filter(r => r[1] && r[1] !== '.' && Number.isFinite(Number(r[1])))
      .map(r => [r[0], Number(r[1])]).reverse();
  }
  if (!rows.length) throw Error('No observations');
  return {date:rows[0][0], value:rows[0][1], previous:rows[1]?.[1] ?? null,
    previousDate:rows[1]?.[0] ?? null,
    yoy:['CPIAUCSL','PCEPI'].includes(series) && rows.length>12 ? +(100*(rows[0][1]/rows[12][1]-1)).toFixed(2) : null};
}
function xmlText(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g,'&')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').trim();
}
async function fed(refresh) {
  const r = await cached('fed:statement', 3600000, async () => {
    const xml = await get('https://www.federalreserve.gov/feeds/press_monetary.xml', false);
    for (const item of xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/g) || []) {
      const field = name => xmlText(item.match(new RegExp('<'+name+'[^>]*>([\\s\\S]*?)</'+name+'>'))?.[1] || '');
      const title = field('title'), url = field('link');
      if (title.includes('FOMC statement') && url.startsWith('https://www.federalreserve.gov/'))
        return {title, url, date:field('pubDate'),
          excerpt:xmlText(field('description')).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,1400)};
    }
    throw Error('No statement');
  }, refresh);
  return r.data || {error:r.message};
}
export async function macro(refresh=false) {
  const results = await Promise.all(FRED.map(async id => [id, await cached('fred:'+id, 6*3600000, () => fred(id), refresh)]));
  const series = {}, feeds = {};
  let stamp = null, partial = false;
  for (const [id, r] of results) {
    series[id] = r.data ? {...r.data, ...(r.status === 'stale' ? {stale:true} : {})} : {error:r.message};
    feeds[id] = {status:r.status, syncedIST:r.syncedIST};
    if (r.syncedAt && (!stamp || r.syncedAt>stamp)) stamp=r.syncedAt;
    if (['stale','error'].includes(r.status)) partial=true;
  }
  return {series, feeds, fetchedAt:stamp, status:!stamp?'error':partial?'stale':'cached', fed:await fed(refresh)};
}
const yahoo = {XAUUSD:'XAUUSD=X', GC:'GC=F', DXY:'DX-Y.NYB', US30:'^DJI', NASDAQ:'^NDX', OIL:'CL=F'};
const twelve = {XAUUSD:'XAU/USD', DXY:'DXY', US30:'DJI', NASDAQ:'NDX', OIL:'WTI/USD'};
async function yahooChart(symbol, interval, span) {
  const result = await get('https://query1.finance.yahoo.com/v8/finance/chart/' +
    encodeURIComponent(symbol) + '?' + query({interval, range:span}));
  const chart = result.chart?.result?.[0], q = chart?.indicators?.quote?.[0];
  if (!q || !chart.timestamp?.length) throw Error('No candles');
  const rows = chart.timestamp.map((time,i) => ({time,open:q.open[i],high:q.high[i],low:q.low[i],close:q.close[i]}))
    .filter(r => [r.open,r.high,r.low,r.close].every(Number.isFinite));
  if (!rows.length) throw Error('No candles');
  return {rows, meta:chart.meta || {}};
}
async function twelveCandles(symbol, interval) {
  if (!process.env.TWELVE_DATA_API_KEY || !twelve[symbol]) throw Error('Not configured');
  const q = query({symbol:twelve[symbol], interval:{'15m':'15min','1h':'1h','4h':'4h'}[interval],
    outputsize:500, timezone:'UTC', apikey:process.env.TWELVE_DATA_API_KEY});
  const result = await get('https://api.twelvedata.com/time_series?' + q);
  const rows = (result.values || []).map(r => ({time:Math.floor(Date.parse(r.datetime.replace(' ','T')+'Z')/1000),
    open:+r.open, high:+r.high, low:+r.low, close:+r.close}))
    .filter(r => Object.values(r).every(Number.isFinite)).sort((a,b) => a.time-b.time);
  if (!rows.length) throw Error('No candles');
  return {rows, source:'Twelve Data', symbol:twelve[symbol]};
}
export async function candles(symbol='XAUUSD', interval='15m', refresh=false) {
  if (!Object.hasOwn(yahoo,symbol) || !['15m','1h','4h'].includes(interval))
    return envelope(null,null,'error','Unsupported symbol or interval.');
  return cached('candles:'+symbol+':'+interval, 90000, async () => {
    if (process.env.TWELVE_DATA_API_KEY) {
      try { return await twelveCandles(symbol,interval); } catch {}
    }
    let result, ticker;
    for (const candidate of symbol === 'XAUUSD' ? [yahoo[symbol], yahoo.GC] : [yahoo[symbol]]) {
      try {
        result = await yahooChart(candidate, interval === '4h' ? '1h' : interval, '1mo');
        ticker = candidate; break;
      } catch {}
    }
    if (!result) throw Error('No price feed');
    let rows = result.rows;
    if (interval === '4h') {
      const bins = new Map();
      for (const r of rows) {
        const t = Math.floor(r.time/14400)*14400;
        if (!bins.has(t)) bins.set(t,{...r,time:t});
        else {
          const b=bins.get(t); b.high=Math.max(b.high,r.high); b.low=Math.min(b.low,r.low); b.close=r.close;
        }
      }
      rows = [...bins.values()];
    }
    return {rows, source:'Yahoo Finance', symbol:ticker};
  }, refresh);
}
export async function quotes(refresh=false) {
  const symbols = ['XAUUSD','DXY','US30','NASDAQ','OIL'];
  return Object.fromEntries(await Promise.all(symbols.map(async symbol => [symbol, await cached('quote:'+symbol, 60000, async () => {
    if (process.env.TWELVE_DATA_API_KEY) {
      try {
        const q = await get('https://api.twelvedata.com/quote?' + query({symbol:twelve[symbol], apikey:process.env.TWELVE_DATA_API_KEY}));
        const price=+q.close, prev=+q.previous_close;
        if (!Number.isFinite(price) || !price || !prev) throw Error('No quote');
        return {price, changePct:100*(price/prev-1), time:Number.isFinite(+q.timestamp) && +q.timestamp>0 ? +q.timestamp : null,
          source:'Twelve Data', symbol:twelve[symbol]};
      } catch {}
    }
    for (const ticker of symbol === 'XAUUSD' ? [yahoo[symbol], yahoo.GC] : [yahoo[symbol]]) {
      try {
        const {rows,meta} = await yahooChart(ticker,'1d','5d');
        const price = meta.regularMarketPrice || rows.at(-1).close;
        const prev = rows.at(-2)?.close || meta.chartPreviousClose;
        return {price, changePct:prev?100*(price/prev-1):null,
          time:meta.regularMarketTime || rows.at(-1).time, source:'Yahoo Finance', symbol:ticker};
      } catch {}
    }
    throw Error('No quote');
  }, refresh)])));
}
export async function calendar(week='thisweek', refresh=false) {
  if (!['thisweek','nextweek'].includes(week)) week='thisweek';
  const r = await cached('calendar:'+week, 3600000, async () => {
    const rows = await get('https://nfs.faireconomy.media/ff_calendar_'+week+'.json');
    if (!Array.isArray(rows) || !rows.length) throw Error('No calendar');
    return rows.map(({title,country,date,impact,forecast,previous,actual}) =>
      ({title,country,date,impact,forecast,previous,actual}));
  }, refresh);
  return {events:r.data || [], fetchedAt:r.syncedAt, syncedIST:r.syncedIST, week, status:r.status,
    ...(r.status==='error' ? {error:r.message} : {})};
}
export async function correlation(refresh=false) {
  return cached('correlation', 300000, async () => {
    const [gold, dollar] = await Promise.all([candles('XAUUSD','1h',refresh),candles('DXY','1h',refresh)]);
    if (!gold.data || !dollar.data) throw Error('Missing prices');
    const a=new Map(gold.data.rows.map(r=>[r.time,r.close])), b=new Map(dollar.data.rows.map(r=>[r.time,r.close]));
    const times=[...a.keys()].filter(t=>b.has(t)).sort((x,y)=>x-y);
    const pairs=[];
    for (let i=1;i<times.length;i++) if (times[i]-times[i-1]<=7200)
      pairs.push([a.get(times[i])/a.get(times[i-1])-1,b.get(times[i])/b.get(times[i-1])-1]);
    const p=pairs.slice(-48);
    if (p.length<10) throw Error('Too few aligned observations');
    const mx=p.reduce((s,v)=>s+v[0],0)/p.length, my=p.reduce((s,v)=>s+v[1],0)/p.length;
    const den=Math.sqrt(p.reduce((s,v)=>s+(v[0]-mx)**2,0)*p.reduce((s,v)=>s+(v[1]-my)**2,0));
    if (!den) throw Error('No variation');
    return {r:p.reduce((s,v)=>s+(v[0]-mx)*(v[1]-my),0)/den, count:p.length,
      gold:gold.data.symbol, dollar:dollar.data.symbol, lastTime:times.at(-1), frequency:'1H returns'};
  }, refresh);
}
