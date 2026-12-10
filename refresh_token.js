// Exchanges the current long-lived Threads token for a fresh 60-day one and prints it to stdout
// (the workflow pipes it straight into the repo secret, so it never appears in logs).
const token = process.env.THREADS_ACCESS_TOKEN;
if (!token) { console.error('THREADS_ACCESS_TOKEN not set'); process.exit(1); }
const url = `https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`;
fetch(url).then((r) => r.json()).then((j) => {
  if (!j.access_token) { console.error('refresh failed:', JSON.stringify(j.error || j)); process.exit(1); }
  console.error(`token refreshed, valid for ${Math.round(j.expires_in / 86400)} days`);
  process.stdout.write(j.access_token);
}).catch((e) => { console.error(e.message); process.exit(1); });
