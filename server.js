// Impostore: server del gioco. Avvio: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const G = require('./gioco');
const PORT = +process.env.PORT || 3000;
const ONLINE = !process.argv.includes('--locale') && !process.env.PORT; // con PORT impostata siamo su un hosting
const lan = Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal);
const info = { url: null, status: ONLINE ? 'attesa' : 'locale', lan: lan ? `http://${lan.address}:${PORT}` : null };

const FILES = { '/': ['index.html', 'text/html; charset=utf-8'], '/qrcode.js': ['qrcode.js', 'text/javascript; charset=utf-8'] };
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const body = req => new Promise((ok, no) => {
  let s = ''; req.setEncoding('utf8');
  req.on('data', d => { s += d; if (s.length > 60000) { no(Object.assign(new Error('Troppi dati.'), { user: true })); req.destroy(); } });
  req.on('end', () => { try { const o = JSON.parse(s || '{}'); ok(o && typeof o === 'object' ? o : {}); } catch { no(Object.assign(new Error('Richiesta non valida.'), { user: true })); } });
  req.on('error', no);
});

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && FILES[u.pathname]) {
      const [f, type] = FILES[u.pathname];
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
      return fs.createReadStream(path.join(__dirname, 'public', f)).pipe(res);
    }
    if (u.pathname === '/api/info') return send(res, 200, info);
    if (req.method !== 'POST') return send(res, 404, { error: 'Pagina non trovata.' });
    const b = await body(req);
    if (u.pathname === '/api/state') return send(res, 200, G.state(b.code, b.token, b.v));
    if (u.pathname === '/api/create') return send(res, 200, G.create(b.name, b.settings));
    if (u.pathname === '/api/join') return send(res, 200, G.join(b.code, b.name));
    if (u.pathname === '/api/act') { G.act(b.code, b.token, b); return send(res, 200, { ok: true }); }
    send(res, 404, { error: 'Pagina non trovata.' });
  } catch (e) {
    if (!e.user) console.error(e);
    if (!res.headersSent) send(res, e.user ? 400 : 500, { error: e.user ? e.message : 'Errore del server.' });
  }
});
server.on('error', e => { console.log(e.code === 'EADDRINUSE' ? '\n  Il gioco è già aperto in un\'altra finestra. Chiudila e riprova.\n' : e); process.exit(1); });
setInterval(() => { try { G.tick(); } catch (e) { console.error(e); } }, 500);

function openBrowser(url) {
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {}
}
let child, closing = false;
function tunnel(tries = 0) {
  info.status = 'attesa'; info.url = null;
  let url = null, log = '';
  // Cloudflare Quick Tunnel: indirizzo https temporaneo, senza account.
  child = spawn(`npx --yes cloudflared@0.9.0 tunnel --url http://127.0.0.1:${PORT}`, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const read = d => {
    log = (log + d).slice(-8000);
    const m = log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/); if (m) url = m[0];
    if (url && !info.url && /Registered tunnel connection/i.test(log)) {
      info.url = url; info.status = 'pronto';
      console.log(`\n  PRONTO! Link da mandare ai giocatori:\n\n     ${url}\n\n  Lascia aperta questa finestra mentre giocate.\n`);
    }
  };
  child.stdout.on('data', read); child.stderr.on('data', read);
  child.on('error', () => {});
  child.on('exit', () => {
    if (closing) return;
    if (tries < 3) return setTimeout(tunnel, 3000, info.url ? 0 : tries + 1);
    info.url = null; info.status = 'errore';
    console.log(`\n  Non riesco a creare il link per internet. Ultimo messaggio:\n  ${log.trim().split('\n').slice(-3).join('\n  ')}\n  Sullo stesso Wi-Fi potete giocare da: ${info.lan || 'nessuna rete trovata'}\n`);
  });
}
const stop = () => { closing = true; if (child && child.pid) { process.platform === 'win32' ? spawn('taskkill', ['/pid', child.pid, '/T', '/F']) : child.kill(); } setTimeout(() => process.exit(0), 300); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('SIGHUP', stop);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  IMPOSTORE è acceso.\n  Su questo computer: http://localhost:${PORT}`);
  if (ONLINE) { console.log('  Sto creando il link per i telefoni (la prima volta può volerci un minuto)...'); tunnel(); }
  if (!process.env.PORT && !process.argv.includes('--no-browser')) openBrowser(`http://localhost:${PORT}`);
});
