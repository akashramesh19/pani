const ZONE = "Australia/Melbourne";
const HOUR = 7;
const MINUTE = 15;

export function melbourneParts(date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const bag = {};
  for (const part of fmt.formatToParts(date)) bag[part.type] = part.value;
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

function offsetMs(instant) {
  const parts = melbourneParts(instant);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - instant.getTime();
}

export function melbourneLocalToUtc(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const corrected = guess - offsetMs(new Date(guess - offsetMs(new Date(guess))));
  return new Date(corrected);
}

export function inMorningWindow(now) {
  const parts = melbourneParts(now);
  return parts.hour === HOUR && parts.minute === MINUTE;
}

export function nextMelbourneMorning(now) {
  const parts = melbourneParts(now);
  let target = melbourneLocalToUtc(parts.year, parts.month, parts.day, HOUR, MINUTE);
  if (target.getTime() <= now.getTime()) {
    const noon = melbourneLocalToUtc(parts.year, parts.month, parts.day, 12, 0);
    const tomorrow = melbourneParts(new Date(noon.getTime() + 24 * 60 * 60 * 1000));
    target = melbourneLocalToUtc(tomorrow.year, tomorrow.month, tomorrow.day, HOUR, MINUTE);
  }
  return target;
}

export function msUntilMorningWindow(now) {
  if (inMorningWindow(now)) return 0;
  return Math.max(0, nextMelbourneMorning(now).getTime() - now.getTime());
}
