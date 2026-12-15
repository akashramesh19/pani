import { inMorningWindow, msUntilMorningWindow } from "../lib/morning-clock.mjs";

const origin = (process.env.PANI_URL ?? "http://127.0.0.1:3847").replace(/\/$/, "");
const url = `${origin}/api/morning`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postMorning() {
  const deadline = Date.now() + 20 * 60 * 1000;
  for (;;) {
    try {
      const response = await fetch(url, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(15 * 60 * 1000),
      });
      console.log(`${new Date().toISOString()} morning ${response.status}`);
      if (response.status === 303 || response.ok) return;
    } catch (error) {
      console.error(`${new Date().toISOString()} morning failed`, error);
    }
    if (Date.now() >= deadline) {
      console.error(`${new Date().toISOString()} morning gave up until tomorrow`);
      return;
    }
    await sleep(30_000);
  }
}

async function waitUntilDue() {
  for (;;) {
    const wait = msUntilMorningWindow(new Date());
    if (wait <= 0) return;
    await sleep(Math.min(wait, 60_000));
  }
}

async function waitOutWindow() {
  while (inMorningWindow(new Date())) await sleep(5_000);
}

for (;;) {
  await waitUntilDue();
  await postMorning();
  await waitOutWindow();
}
