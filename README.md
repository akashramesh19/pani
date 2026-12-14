# Pani

Pani searches Seek and LinkedIn each Melbourne morning, ranks the roles against your profile, writes a job-specific resume, and emails you a briefing when Gmail is configured. You edit the packet on the review page. Approve submits it. Dry run is on until you turn it off, so the first applies stop before the final button.

Resumes are saved as `Documents/resumes/<Company>/Akash_Ramesh_Resume.pdf`.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3847. Set your profile, import your CV on Facts and accept each fact, then run the morning search from the desk.

Copy `.env.example` to `.env.local` and set `GMAIL_USER` and `GMAIL_APP_PASSWORD` when you want the briefing to leave your inbox. Until then the briefing stays on the desk and roles remain ready to review.

Live submit stays in dry run by default. Turn it off on the profile page only after you have watched a run stop on the last step. Workday roles stay ready for you to finish. A role is marked submitted only after a confirmation page.

## Tests

```bash
npm test
```
