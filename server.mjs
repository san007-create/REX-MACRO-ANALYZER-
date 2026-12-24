import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import * as data from './data-layer.mjs';

const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const hosted = Boolean(process.env.PORT) && portIndex < 0;
const port = portIndex >= 0 ? Number(args[portIndex+1]) : Number(process.env.PORT || 28765);
const host = hosted ? '0.0.0.0' : '127.0.0.1';
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid port');
const assets = new Map([
  ['index.html','text/html'], ['gold.js','text/javascript'], ['gold.css','text/css'],
  ['theme.js','text/javascript'], ['theme.css','text/css'], ['desk.js','text/javascript'], ['desk.css','text/css'],
  ['journey.js','text/javascript'], ['journey.css','text/css'],
  ['journey-posts.json','application/json'], ['riskguard.js','text/javascript'], ['header.css','text/css'], ['header.jpg','image/jpeg'], ['bg.js','text/javascript'], ['bg-gold.jpg','image/jpeg'], ['bg-sessions.jpg','image/jpeg'], ['bg-calendar.jpg','image/jpeg'], ['bg-macro.jpg','image/jpeg'], ['bg-fed.jpg','image/jpeg'], ['bg-community.jpg','image/jpeg'], ['bg-risk.jpg','image/jpeg'], ['bg-journal.jpg','image/jpeg'], ['bg-journey.jpg','image/jpeg'], 
  ['manifest.webmanifest','application/manifest+json'], ['sw.js','text/javascript'],
  ['icon-192.png','image/png'], ['icon-512.png','image/png'], ['apple-touch-icon.png','image/png']
]);
function json(res, body, status=200) {
  const text = JSON.stringify(body);
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(text);
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET') return json(res, {error:'Method not allowed'}, 405);
    const url = new URL(req.url, 'http://127.0.0.1:' + port);
    const q = url.searchParams, refresh = q.get('refresh') === '1';
    switch (url.pathname) {
      case '/api/local-journey': {
        try {
          const historyFile = hosted ? path.join(data.root, 'history.json') :
            path.join(data.root, '.sessiondesk', 'My Journey', 'history.json');
          const history = await fs.promises.readFile(historyFile, 'utf8');
          return json(res, {available:true, accounts:JSON.parse(history)});
        } catch { return json(res, {available:false}); }
      }
      case '/api/health': return json(res, {app:'Session Desk', backend:'node', version:2, pid:process.pid});
      case '/api/macro': return json(res, await data.macro(refresh));
      case '/api/quotes': return json(res, await data.quotes(refresh));
      case '/api/candles': return json(res, await data.candles(q.get('symbol') || 'XAUUSD', q.get('interval') || '15m', refresh));
      case '/api/calendar': return json(res, await data.calendar(q.get('week') || 'thisweek', refresh));
      case '/api/correlation': return json(res, await data.correlation(refresh));
    }
    const asset = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!assets.has(asset)) return json(res, {error:'Not found'}, 404);
    const bytes = await fs.promises.readFile(path.join(data.root, asset));
    res.writeHead(200, {'Content-Type':assets.get(asset)+(/\.(png|jpg)$/.test(asset)?'':'; charset=utf-8'), 'Cache-Control':'no-cache'});
    res.end(bytes);
  } catch {
    if (!res.headersSent) json(res, {error:'Local service could not complete the request.'}, 500);
    else res.end();
  }
});
let activePort = port;
let attempts = 0;
server.on('error', err => {
  if (err.code === 'EADDRINUSE' && ++attempts < 20 && activePort < 65535) {
    console.log('Port ' + activePort + ' is busy. Trying ' + (activePort + 1) + '.');
    activePort++;
    server.listen(activePort, host);
    return;
  }
  console.error('Session Desk could not start. ' + err.code);
  process.exitCode = 1;
});
server.listen(activePort, host, () => {
  const url = 'http://127.0.0.1:' + activePort + '/';
  console.log('Session Desk is running at ' + url + '  (Ctrl+C to stop)');
  if (!hosted && !args.includes('--no-browser')) {
    if (process.platform === 'win32') execFile('rundll32.exe', ['url.dll,FileProtocolHandler',url], () => {});
    else if (process.platform === 'darwin') execFile('open',[url],() => {});
    else execFile('xdg-open',[url],() => {});
  }
});
