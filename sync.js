// Run on the laptop: copies new infographics from the source folder into images/,
// rebuilds the queue, and pushes everything to GitHub so the cloud schedule can post it.
// Usage: node sync.js            (copy + rebuild + git push)
//        node sync.js --no-push  (copy + rebuild only)
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const cfg = require('./config.json');

const dest = path.join(__dirname, cfg.imageDir);
fs.mkdirSync(dest, { recursive: true });
let added = 0;
for (const f of fs.readdirSync(cfg.sourceDir)) {
  const src = path.join(cfg.sourceDir, f);
  if (!/\.(png|jpe?g)$/i.test(f) || !fs.statSync(src).isFile()) continue; // skips Reference_Pattern/ and source/
  if (!fs.existsSync(path.join(dest, f))) { fs.copyFileSync(src, path.join(dest, f)); added++; }
}
console.log(`copied ${added} new image(s)`);

execSync('node build_queue.js', { cwd: __dirname, stdio: 'inherit' }); // fails loudly if a new image has no caption

if (!process.argv.includes('--no-push')) {
  const run = (c) => execSync(c, { cwd: __dirname, stdio: 'inherit' });
  run('git pull --rebase --autostash');
  run('git add -A images data/captions_src.js data/queue.json');
  try { run('git commit -m "Sync infographics and queue"'); } catch { console.log('nothing new to commit'); }
  run('git push');
}
