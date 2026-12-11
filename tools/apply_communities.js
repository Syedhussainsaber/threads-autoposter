// Rewrites the topic tag (3rd field) of every entry in data/captions_src.js from tools/community_map.js.
const fs = require('fs');
const path = require('path');
const map = require('./community_map.js');
const file = path.join(__dirname, '..', 'data', 'captions_src.js');
let src = fs.readFileSync(file, 'utf8');
let changed = 0;
const seen = new Set();
src = src.replace(/\["([^"]+)","([^"]+)","([^"]+)",`/g, (m, slug, cat, tag) => {
  seen.add(slug);
  if (!map[slug]) throw new Error(`no community for ${slug}`);
  if (map[slug] !== tag) changed++;
  return `["${slug}","${cat}","${map[slug]}",\``;
});
for (const k of Object.keys(map)) if (!seen.has(k)) throw new Error(`map has unknown slug ${k}`);
fs.writeFileSync(file, src);
console.log(`updated ${changed} tags across ${seen.size} captions`);
