// Optional local API. The browser and this endpoint import the same solver.
const http = require('node:http');
const solver = require('./docs/solver').create(require('./docs/words'));

function serve(req, res) {
  function send(status, payload) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(payload));
  }
  if (req.url !== '/api/suggest') return send(404, {error:'Unknown route'});
  if (req.method !== 'POST') {
    res.setHeader('Allow','POST');
    return send(405, {error:'Use POST'});
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return send(415, {error:'Expected JSON'});
  }
  let size = 0;
  const parts = [];
  req.on('data', part => {
    if (res.writableEnded) return;
    size += part.length;
    if (size > 1024) return send(413, {error:'Body exceeds 1024 bytes'});
    parts.push(part);
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    let clues;
    try {
      clues = JSON.parse(Buffer.concat(parts).toString());
    } catch {
      return send(400, {error:'Invalid JSON'});
    }
    const keys = ['pattern','missed','strategy'];
    if (typeof clues?.pattern !== 'string' ||
        Object.entries(clues).some(([k,v]) => !keys.includes(k) || typeof v !== 'string')) {
      return send(400, {error:'Provide a pattern and optional missed and strategy strings only'});
    }
    try {
      send(200, solver.analyze(clues.pattern, clues.missed, clues.strategy ?? 'tactical'));
    } catch (error) {
      send(400, {error:error.message});
    }
  });
}

if (require.main === module) {
  http.createServer(serve).listen(8070, '127.0.0.1', () =>
    console.log('POST JSON to http://127.0.0.1:8070/api/suggest'));
}
module.exports = serve;
