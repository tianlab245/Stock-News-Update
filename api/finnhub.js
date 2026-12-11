// Proxy for the Finnhub API. Keeps the API key on the server and lets
// Vercel's edge cache hold each answer, so many visitors share one call.
// Only the endpoints listed below can be reached.

const BASE = 'https://finnhub.io/api/v1';
const SYMBOL = /^[A-Z0-9][A-Z0-9.\-]{0,11}$/;

const day = (offset = 0) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

// name -> [path, params builder, seconds to cache]
const ROUTES = {
  quote:    [s => ['/quote', {symbol: s}], 60],
  profile:  [s => ['/stock/profile2', {symbol: s}], 86400],
  news:     [s => ['/company-news', {symbol: s, from: day(-7), to: day()}], 900],
  rec:      [s => ['/stock/recommendation', {symbol: s}], 43200],
  metric:   [s => ['/stock/metric', {symbol: s, metric: 'all'}], 43200],
  earnings: [s => ['/calendar/earnings', {symbol: s, from: day(), to: day(120)}], 21600],
  peers:    [s => ['/stock/peers', {symbol: s}], 86400],
  market:   [() => ['/news', {category: 'general'}], 900],
  search:   [q => ['/search', {q}], 86400],
};

const memo = new Map(); // warm-instance cache: key -> {until, body}

module.exports = async (req, res) => {
  const key = process.env.FINNHUB_KEY;
  if (!key) return send(res, 500, {error: 'The server has no FINNHUB_KEY set.'}, 0);

  const {fn = '', symbol = '', q = ''} = req.query || {};
  const route = ROUTES[fn];
  if (!route) return send(res, 400, {error: 'Unknown data type.'}, 0);

  let arg = '';
  if (fn === 'search') {
    arg = String(q).trim().slice(0, 40);
    if (!arg) return send(res, 400, {error: 'Empty search.'}, 0);
  } else if (fn !== 'market') {
    arg = String(symbol).trim().toUpperCase();
    if (!SYMBOL.test(arg)) return send(res, 400, {error: 'That does not look like a ticker.'}, 0);
  }

  const [build, ttl] = route;
  const [path, params] = build(arg);
  const cacheKey = fn + ':' + arg;
  const hit = memo.get(cacheKey);
  if (hit && hit.until > Date.now()) return send(res, 200, hit.body, ttl);

  const url = BASE + path + '?' + new URLSearchParams(params);
  try {
    const r = await fetch(url, {headers: {'X-Finnhub-Token': key}});
    if (r.status === 429) {
      res.setHeader('Retry-After', '5');
      return send(res, 429, {error: 'The data service is busy. Try again in a few seconds.'}, 0);
    }
    if (!r.ok) return send(res, 502, {error: `The data service answered ${r.status}.`}, 0);
    let body = await r.json();
    if (fn === 'market' || fn === 'news') body = Array.isArray(body) ? body.slice(0, 40) : [];
    memo.set(cacheKey, {until: Date.now() + ttl * 1000, body});
    if (memo.size > 500) memo.delete(memo.keys().next().value);
    return send(res, 200, body, ttl);
  } catch (e) {
    return send(res, 502, {error: 'Could not reach the data service.'}, 0);
  }
};

function send(res, status, body, ttl) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', ttl ? `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}` : 'no-store');
  res.end(JSON.stringify(body));
}
