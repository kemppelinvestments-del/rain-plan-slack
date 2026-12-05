import crypto from 'node:crypto';
// Slash command /rainplan [place]. Needs only the `commands` bot scope: the reply goes back
// through the slash-command response itself (response_type: in_channel), so no chat:write.
export const config = { api: { bodyParser: false } };

async function rawBody(req) { const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks).toString('utf8'); }

export function verifySlack(headers, body, secret, now = Date.now()) {
  const ts = headers['x-slack-request-timestamp'], sig = headers['x-slack-signature'];
  if (!secret || !ts || !sig) return false;
  if (Math.abs(now / 1000 - +ts) > 300) return false; // replay guard: 5 minutes
  const mine = 'v0=' + crypto.createHmac('sha256', secret).update(`v0:${ts}:${body}`).digest('hex');
  return mine.length === sig.length && crypto.timingSafeEqual(Buffer.from(mine), Buffer.from(sig));
}

async function geocode(place) {
  if (!place) return { name: 'Jonesville, NC', lat: 36.2393, lon: -80.8448 };
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&country=US&name=${encodeURIComponent(place.split(',')[0])}`);
  const j = await r.json();
  const g = j.results && j.results[0];
  if (!g) return null;
  return { name: `${g.name}, ${g.admin1 || g.country_code}`, lat: g.latitude, lon: g.longitude };
}

export async function rainPlan(place) {
  const loc = await geocode(place);
  if (!loc) return { response_type: 'ephemeral', text: `I couldn't find "${place}". Try a US town name, like /rainplan Elkin.` };
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&hourly=precipitation_probability,temperature_2m&temperature_unit=fahrenheit&forecast_hours=12&timezone=America%2FNew_York`);
  const j = await r.json();
  const hrs = j.hourly.time.map((t, i) => ({ t, p: j.hourly.precipitation_probability[i], f: Math.round(j.hourly.temperature_2m[i]) }));
  const fmt = (t) => { const h = +t.slice(11, 13); return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); };
  const dry = []; let cur = null;
  for (const h of hrs) { if (h.p < 30) { if (!cur) cur = { a: h.t, b: h.t }; else cur.b = h.t; } else if (cur) { dry.push(cur); cur = null; } }
  if (cur) dry.push(cur);
  const worst = hrs.reduce((m, h) => h.p > m.p ? h : m, hrs[0]);
  const endLabel = (t) => { const h = (+t.slice(11, 13) + 1) % 24; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); };
  const windows = dry.map(w => `${fmt(w.a)} to ${endLabel(w.b)}`);
  const bar = hrs.map(h => `${fmt(h.t).padStart(5)}  ${'█'.repeat(Math.round(h.p / 10)).padEnd(10, '·')} ${String(h.p).padStart(3)}%  ${h.f}°F`).join('\n');
  const text = `Rain plan for ${loc.name}, next 12 hours`;
  return {
    response_type: 'in_channel', text,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text } },
      { type: 'section', text: { type: 'mrkdwn', text: dry.length ? `*Dry windows (rain chance under 30%):* ${windows.join(', ')}\n*Wettest hour:* ${fmt(worst.t)} at ${worst.p}%` : `*No dry window in the next 12 hours.* Wettest hour: ${fmt(worst.t)} at ${worst.p}%. Keep work indoors.` } },
      { type: 'section', text: { type: 'mrkdwn', text: '```' + bar + '```' } },
      { type: 'context', elements: [{ type: 'mrkdwn', text: 'Forecast: Open-Meteo. Use it to plan outdoor work like mowing, site repairs and hookup fixes.' }] },
    ],
  };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    // Labeled preview for people without Slack: same output, not posted anywhere.
    const url = new URL(req.url, 'http://x');
    return res.status(200).json({ preview: true, note: 'Preview of the reply. In Slack this is posted by /rainplan.', ...(await rainPlan(url.searchParams.get('place') || '')) });
  }
  const body = await rawBody(req);
  if (!verifySlack(req.headers, body, process.env.SLACK_SIGNING_SECRET)) return res.status(401).send('bad signature');
  const params = new URLSearchParams(body);
  try { res.status(200).json(await rainPlan((params.get('text') || '').trim())); }
  catch (e) { res.status(200).json({ response_type: 'ephemeral', text: 'The forecast service did not answer. Try again in a minute.' }); }
}
