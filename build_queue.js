// Builds data/queue.json from data/captions_src.js.
// Checks every caption (500-char limit, valid topic tag, image exists) and orders the
// queue so each day's 5 posts mix different audience buckets.
// Already-posted files (data/posted.json) are kept out of the queue.
const fs = require('fs');
const path = require('path');
const cfg = require('./config.json');

const src = require('./data/captions_src.js');
const postedFile = path.join(__dirname, 'data', 'posted.json');
const posted = fs.existsSync(postedFile) ? JSON.parse(fs.readFileSync(postedFile, 'utf8')) : [];
const postedSet = new Set(posted.map(p => p.file));

const errors = [];
const items = src.map(([slug, cat, tag, text]) => {
  const file = `gravipoint_new_${slug}.png`;
  const full = path.join(__dirname, cfg.imageDir, file);
  if (!fs.existsSync(full)) errors.push(`missing image: ${file}`);
  const len = [...text].length;
  if (len > 500) errors.push(`${file}: caption ${len} chars (>500)`);
  if (!tag || tag.length > 50 || /[.&]/.test(tag)) errors.push(`${file}: bad topic tag "${tag}"`);
  return { file, cat, tag, text, len };
});

// Every PNG in the folder must have a caption, so nothing is silently skipped.
const known = new Set(items.map(i => i.file));
for (const f of fs.readdirSync(path.join(__dirname, cfg.imageDir)).filter(f => /\.(png|jpe?g)$/i.test(f))) {
  if (!known.has(f)) errors.push(`no caption for ${f}`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// Round-robin across buckets, largest bucket first, so the same topic rarely repeats back to back.
const buckets = {};
for (const it of items) if (!postedSet.has(it.file)) (buckets[it.cat] ||= []).push(it);
const order = Object.keys(buckets).sort((a, b) => buckets[b].length - buckets[a].length);
const queue = [];
while (order.some(c => buckets[c].length)) {
  for (const c of order) if (buckets[c].length) queue.push(buckets[c].shift());
}

fs.writeFileSync(path.join(__dirname, 'data', 'queue.json'), JSON.stringify(queue, null, 2));
const max = Math.max(...items.map(i => i.len));
console.log(`queue: ${queue.length} posts (${postedSet.size} already posted), longest caption ${max} chars`);
console.log(`days of content at ${cfg.slots.length}/day: ${(queue.length / cfg.slots.length).toFixed(1)}`);
