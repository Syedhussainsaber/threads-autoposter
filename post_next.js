// Posts the next infographic in data/queue.json to Threads via the official Threads API.
// Runs every 15 minutes in GitHub Actions. It posts at most one per run, and only when
// fewer posts have gone out today (US Eastern) than slots that are already due. A late or
// skipped cloud run is therefore caught up by the next one, and nothing ever posts twice.
//
// Usage: node post_next.js            normal scheduled run
//        node post_next.js --now      ignore the slot clock and post the next one (first live test)
//        node post_next.js --status   what's left and what's due
// Env: THREADS_ACCESS_TOKEN, IMAGE_BASE_URL (public base URL of images/),
//      GITHUB_TOKEN + GITHUB_REPOSITORY (to open the low-stock issue, which emails the owner).
const fs = require('fs');
const path = require('path');
const cfg = require('./config.json');

const DATA = path.join(__dirname, 'data');
const QUEUE = path.join(DATA, 'queue.json');
const POSTED = path.join(DATA, 'posted.json');
const STATE = path.join(DATA, 'state.json');
const API = 'https://graph.threads.net/v1.0';

const readJson = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`${new Date().toISOString()} ${m}`);

// Date and minutes-past-midnight in the audience time zone.
function localNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: cfg.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute };
}
const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

async function api(method, url, params) {
  const body = new URLSearchParams(params);
  // Retry dropped connections. Never retry the publish call: it may have gone through.
  let res;
  for (let i = 0; ; i++) {
    try { res = method === 'GET' ? await fetch(`${url}?${body}`) : await fetch(url, { method, body }); break; }
    catch (e) { if (i >= 2 || url.endsWith('threads_publish')) throw e; await sleep(5000 * (i + 1)); }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`${res.status} ${JSON.stringify(json.error || json)}`);
  return json;
}

function remaining() {
  const done = new Set(readJson(POSTED, []).map((p) => p.file));
  return readJson(QUEUE, []).filter((q) => !done.has(q.file));
}

async function openIssue(title, body) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) { log(`(no GitHub token) ${title}`); return; }
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify({ title, body: `@${cfg.notifyGithubUser} ${body}` }),
  });
  log(`issue "${title}" -> ${res.status}`);
}

// Warn once when stock drops to the threshold, and once more when it is empty.
async function checkStock() {
  const left = remaining().length;
  const days = left / cfg.slots.length;
  const state = readJson(STATE, {});
  if (left === 0 && state.warnedEmpty !== true) {
    await openIssue('Threads autoposter: infographics have run out',
      'every infographic in the queue has been posted. Add new ones to D:\\personal\\Claude_Infographics, write their captions, and run `node sync.js` on the laptop.');
    state.warnedEmpty = true;
  } else if (left > 0 && days <= cfg.lowStockWarnDays && !state.warnedLow) {
    await openIssue(`Threads autoposter: ${left} infographics left`,
      `only ${left} infographics are left in the queue, about ${days.toFixed(1)} days at ${cfg.slots.length} a day.`);
    state.warnedLow = true;
  }
  if (left > cfg.slots.length * cfg.lowStockWarnDays) { state.warnedLow = false; state.warnedEmpty = false; }
  writeJson(STATE, state);
}

async function main() {
  // Set by gravipoint-pins when Buffer takes over, so the two never post the same thing.
  if (cfg.paused) { log('paused: posting moved to Buffer'); return; }
  const now = localNow();
  const posted = readJson(POSTED, []);
  const doneSlots = new Set(posted.filter((p) => p.localDay === now.day).map((p) => p.slot));
  // The slot to fill is the latest one that has started. If a cloud run is late it is still
  // filled, up to lateMinutes late; an older missed slot is skipped (its post just moves to the
  // next slot), so posts never bunch up.
  const slot = [...cfg.slots].reverse().find((s) => toMins(s) <= now.mins && now.mins - toMins(s) <= (cfg.lateMinutes || 120));
  const left = remaining();

  if (process.argv.includes('--status')) {
    console.log(`${cfg.timezone} ${now.day} ${String(Math.floor(now.mins / 60)).padStart(2, '0')}:${String(now.mins % 60).padStart(2, '0')}`);
    console.log(`current slot: ${slot || 'none'} (${slot && doneSlots.has(slot) ? 'done' : 'open'}), posted today: ${doneSlots.size}, left in queue: ${left.length}, next: ${left[0]?.file || 'none'}`);
    return;
  }
  const force = process.argv.includes('--now');
  if (!force && (!slot || doneSlots.has(slot))) { log(`nothing due (slot ${slot || 'none'})`); return; }
  // Hard minimum gap between any two posts, even when a late run is catching up a slot.
  const last = posted.length ? Date.parse(posted[posted.length - 1].postedAt) : 0;
  const sinceLast = (Date.now() - last) / 60000;
  if (!force && sinceLast < (cfg.minGapMinutes || 0)) { log(`slot ${slot} waiting: last post was ${Math.round(sinceLast)} min ago`); return; }
  if (!left.length) { await checkStock(); return; }

  const item = left[0];
  const base = (process.env.IMAGE_BASE_URL || '').replace(/\/$/, '');
  const imageUrl = `${base}/${encodeURIComponent(item.file)}`;
  if (cfg.dryRun) { log(`DRY RUN would post ${item.file} [${item.tag}] ${imageUrl}`); return; }

  const token = process.env.THREADS_ACCESS_TOKEN;
  if (!token || !base) throw new Error('THREADS_ACCESS_TOKEN and IMAGE_BASE_URL must be set');

  log(`posting ${item.file}`);
  const container = await api('POST', `${API}/me/threads`, {
    media_type: 'IMAGE', image_url: imageUrl, text: item.text, topic_tag: item.tag,
    alt_text: `Infographic: ${item.text.split('\n')[0]}`.slice(0, 1000), access_token: token,
  });
  // Meta needs time to fetch the image; their docs suggest waiting about 30 seconds.
  let ready = false;
  for (let i = 0; i < 12 && !ready; i++) {
    await sleep(i === 0 ? 20000 : 10000);
    const st = await api('GET', `${API}/${container.id}`, { fields: 'status,error_message', access_token: token });
    if (st.status === 'ERROR' || st.status === 'EXPIRED') throw new Error(`container ${st.status}: ${st.error_message}`);
    ready = st.status === 'FINISHED';
  }
  if (!ready) throw new Error('container not ready after 2 minutes');
  const pub = await api('POST', `${API}/me/threads_publish`, { creation_id: container.id, access_token: token });
  let permalink = '';
  try { permalink = (await api('GET', `${API}/${pub.id}`, { fields: 'permalink', access_token: token })).permalink; } catch {}

  posted.push({ file: item.file, tag: item.tag, mediaId: pub.id, permalink, postedAt: new Date().toISOString(), localDay: now.day, slot: force ? 'manual' : slot });
  writeJson(POSTED, posted);
  log(`posted ${item.file} -> ${permalink || pub.id}`);
  await checkStock();
}

main().catch((e) => { log(`ERROR ${e.message}`); process.exit(1); });
