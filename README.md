# Pani

Pani searches Seek and LinkedIn each Melbourne morning, ranks the roles against your profile, writes a job-specific resume, and emails you a briefing when Gmail is configured. You edit the packet on the review page. Approve submits it. Dry run is on until you turn it off, so the first applies stop before the final button.

On a laptop, resumes are saved as `Documents/resumes/<Company>/Akash_Ramesh_Resume.pdf`. On the server, `PANI_RESUMES` is the folder, and it wins over the resumes path saved on the profile page.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3847. Set your profile, import your CV on Facts and accept each fact, then run the morning search from the desk.

Copy `.env.example` to `.env.local` and set `GMAIL_USER` and `GMAIL_APP_PASSWORD` when you want the briefing to leave your inbox. Until then the briefing stays on the desk and roles remain ready to review.

Live submit stays in dry run by default. Turn it off on the profile page only after you have watched a run stop on the last step. Workday roles stay ready for you to finish. A role is marked submitted only after a confirmation page.

## Always on

Use this when the Mac is asleep. A small VPS (about 2 GB of RAM and a persistent disk) runs the app. Fly, Railway, and Vercel do not fit: the tracker is a SQLite file, the morning search stays running, and a later browser session for Seek or LinkedIn needs the same machine.

On the server, install Docker and clone the repo. Copy `.env.example` to `.env` and set:

- `GMAIL_USER` and `GMAIL_APP_PASSWORD` so the briefing can leave your inbox
- `APP_ORIGIN` to the Tailscale URL below, so the links in that email open the desk
- `ANTHROPIC_API_KEY` so Claude Sonnet 5.5 can order the roles that passed the rules and draft blank answers. `PANI_MODEL_NAME` defaults to `claude-sonnet-5-5`. A Pro plan needs a Claude Console key. Max includes $100 a month of API credit and Ultra includes $200. If the key is missing, or Claude does not answer, the briefing still goes out in rule-score order.

Then:

```bash
docker compose up -d --build
```

The app listens on port 3847 inside the container. Docker publishes that port only on the server's loopback, `127.0.0.1:3847`. Leave it closed on the public firewall.

`PANI_DB` is `/data/pani.sqlite` and `PANI_RESUMES` is `/resumes`. Both are Docker volumes (`pani-data` and `pani-resumes`), so a rebuild keeps the tracker and the PDFs. The morning email attaches each PDF, and the review page downloads it.

### Open the desk

Install Tailscale on the server, your phone, and your Mac. On the server:

```bash
sudo tailscale serve --bg http://127.0.0.1:3847
```

Tailscale prints an `https://….ts.net` URL. Put that URL in `APP_ORIGIN` and run `docker compose up -d` again. Only devices on your tailnet can open the desk. There is no login on the app, so do not put Pani on a public URL.

### Morning run

The `scheduler` container waits until 07:15 Australia/Melbourne and POSTs `/api/morning`. If the app is still starting, it retries for 20 minutes. `npm run dev` and `npm start` on a laptop stay on `127.0.0.1` and do not start the scheduler. The **Run this morning** button still works.

### Google Drive copy

Skip this if the email attachment is enough. To also drop the PDFs in a Drive folder you already have, install `rclone` on the server, run `rclone config`, and name the Drive remote `drive`. At 08:15 Melbourne time, after the morning run has finished:

```bash
docker run --rm -v pani-resumes:/resumes:ro -v ~/.config/rclone:/config/rclone rclone/rclone:latest copy /resumes "drive:Pani resumes"
```

The server file stays the one the tracker points at.

## Tests

```bash
npm test
```
