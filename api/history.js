// One year of daily closes and past dividends for one ticker.
// Uses Yahoo Finance's public chart endpoint (no key), with Stooq as a
// fallback for prices. Neither is an official API, so the page treats
// this data as optional.

const SYMBOL = /^[A-Z0-9][A-Z0-9.\-]{0,11}$/;
const TTL = 6 * 3600;
const memo = new Map();

module.exports = async (req, res) => {
  const sym = String((req.query || {}).symbol || '').trim().toUpperCase();
  if (!SYMBOL.test(sym)) return send(res, 400, {error: 'That does not look like a ticker.'}, 0);
  const hit = memo.get(sym);
  if (hit && hit.until > Date.now()) return send(res, 200, hit.body, TTL);

  let body = await fromYahoo(sym).catch(() => null);
  if (!body) body = await fromStooq(sym).catch(() => null);
  if (!body) return send(res, 502, {error: 'No price history found.'}, 0);
  memo.set(sym, {until: Date.now() + TTL * 1000, body});
  if (memo.size > 300) memo.delete(memo.keys().next().value);
  return send(res, 200, body, TTL);
};

async function fromYahoo(sym) {
  const y = sym.replace(/\./g, '-');
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?range=1y&interval=1d&events=div`;
  const r = await fetch(url, {headers: {'User-Agent': 'Mozilla/5.0 (stock-news-desk)'}});
  if (!r.ok) return null;
  const j = await r.json();
  const c = j && j.chart && j.chart.result && j.chart.result[0];
  if (!c || !c.timestamp) return null;
  const close = (c.indicators.quote[0] || {}).close || [];
  const dates = [], closes = [];
  c.timestamp.forEach((t, i) => { if (close[i] != null) { dates.push(new Date(t * 1000).toISOString().slice(0, 10)); closes.push(+close[i].toFixed(4)); } });
  const divs = Object.values((c.events && c.events.dividends) || {})
    .map(d => ({date: new Date(d.date * 1000).toISOString().slice(0, 10), amount: +d.amount}))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {source: 'Yahoo Finance', dates, closes, dividends: divs};
}

async function fromStooq(sym) {
  const s = sym.toLowerCase().replace(/\./g, '-') + '.us';
  const r = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`);
  if (!r.ok) return null;
  const rows = (await r.text()).trim().split('\n').slice(1).map(l => l.split(','));
  const cut = new Date(Date.now() - 366 * 864e5).toISOString().slice(0, 10);
  const keep = rows.filter(x => x[0] >= cut && !isNaN(+x[4]));
  if (!keep.length) return null;
  return {source: 'Stooq', dates: keep.map(x => x[0]), closes: keep.map(x => +x[4]), dividends: []};
}

function send(res, status, body, ttl) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', ttl ? `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}` : 'no-store');
  res.end(JSON.stringify(body));
}
