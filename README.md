# Threads infographic autoposter

Posts 8 GraviPoint infographics a day to Threads (@syedhussainsaber) for a US audience.
It's free: the official Threads API plus GitHub Actions. Posting runs in the cloud, so the laptop can be off.

## How it works

- `images/` holds the infographics, and `data/captions_src.js` holds each caption and its topic tag.
- `node build_queue.js` checks every caption (500-char limit, one valid topic tag, image present) and writes `data/queue.json`. The queue is mixed so each day covers different topics.
- `.github/workflows/post.yml` runs every 15 minutes. It posts the next infographic when one of these US Eastern slots comes due: **7:00, 9:00, 11:00 AM, 1:00, 3:00, 5:00, 7:00 and 9:00 PM**, always at least 2 hours apart. In IST that's 5:30, 7:30, 9:30 and 11:30 PM, then 1:30, 3:30, 5:30 and 7:30 AM (one hour earlier from March to November).
- `data/posted.json` records every post, so nothing repeats. It's committed back to the repo after each run.
- When 3 days or fewer of infographics are left, and again when they run out, the workflow opens a GitHub issue that @mentions you. GitHub emails you about it.
- `.github/workflows/refresh-token.yml` renews the 60-day Threads token every Monday.

## Adding new infographics (laptop on)

1. Drop the PNGs into `D:\personal\Claude_Infographics`.
2. Add a caption line for each one in `data/captions_src.js`, or ask Claude to write them.
3. Run `node sync.js`. It copies the images, rebuilds the queue and pushes everything to GitHub in one go.

## One-time setup

1. **Meta app (free).** At developers.facebook.com, create an app and pick the "Access the Threads API" use case.
   - Add the `threads_basic` and `threads_content_publish` permissions.
   - Under App roles, add your Threads account as a Threads Tester. Accept the invite in Threads: Settings > Account > Website permissions > Invites.
   - In the use case settings, use the User Token Generator to create a long-lived token.
2. **GitHub secrets** for this repo:
   - `THREADS_ACCESS_TOKEN`: the token from step 1. Set it with `gh secret set THREADS_ACCESS_TOKEN` and paste it when prompted.
   - `GH_SECRETS_PAT`: a fine-grained personal access token for this repo only, with "Secrets: Read and write". The weekly token refresh uses it.
3. Set `"dryRun": false` in `config.json` and push.
4. For the first live test, go to Actions > Post to Threads > Run workflow and tick "now".
