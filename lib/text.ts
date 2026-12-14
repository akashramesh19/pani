import { createHash } from "node:crypto";

export const SENIORITY = ["intern", "junior", "mid", "senior", "staff", "principal"] as const;
export type Seniority = (typeof SENIORITY)[number];

export const WORK_RIGHTS = ["citizen", "pr", "visa_full", "visa_sponsor"] as const;
export type WorkRights = (typeof WORK_RIGHTS)[number];

export const TECH = [
  "typescript",
  "javascript",
  "react",
  "next.js",
  "nextjs",
  "node",
  "node.js",
  "python",
  "go",
  "golang",
  "java",
  "kotlin",
  "rust",
  "ruby",
  "rails",
  "php",
  "c#",
  ".net",
  "aws",
  "gcp",
  "azure",
  "kubernetes",
  "docker",
  "terraform",
  "postgres",
  "postgresql",
  "mysql",
  "redis",
  "kafka",
  "graphql",
  "sql",
  "html",
  "css",
  "tailwind",
  "vue",
  "angular",
  "swift",
  "django",
  "flask",
  "spring",
  "elasticsearch",
  "mongodb",
  "ci/cd",
  "linux",
];

export function melbourneDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function melbourneDateFromIso(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return melbourneDate(date);
}

export function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(pty|ltd|limited|inc|llc|co)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function fingerprint(company: string, title: string, description: string) {
  const body = description.toLowerCase().replace(/\s+/g, " ").trim();
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 16);
  return `${normalizeName(company)}|${normalizeName(title)}|${hash}`;
}

export function parseSalary(label: string | null | undefined): { min: number | null; max: number | null } {
  if (!label) return { min: null, max: null };
  const matches = [...label.matchAll(/\$?\s*(\d[\d,]*(?:\.\d+)?)(\s*[kK])?/g)];
  const numbers = matches
    .map((match) => {
      const raw = Number(match[1].replace(/,/g, ""));
      if (!Number.isFinite(raw)) return null;
      return /k/i.test(match[2] ?? "") || raw < 1000 ? Math.round(raw < 1000 ? raw * 1000 : raw) : Math.round(raw);
    })
    .filter((value): value is number => value != null && value >= 1000);
  if (numbers.length === 0) return { min: null, max: null };
  return { min: Math.min(...numbers), max: Math.max(...numbers) };
}

export function extractYears(description: string) {
  const found = [...description.matchAll(/(\d+)\s*\+?\s*(?:years|yrs)/gi)].map((match) => Number(match[1]));
  if (found.length === 0) return null;
  return Math.max(...found);
}

export function extractSeniority(description: string): Seniority | null {
  const text = description.toLowerCase();
  if (/\bprincipal\b/.test(text)) return "principal";
  if (/\bstaff\b/.test(text)) return "staff";
  if (/\bsenior\b|\bsr\b/.test(text)) return "senior";
  if (/\bjunior\b|\bgraduate\b/.test(text)) return "junior";
  if (/\bintern\b/.test(text)) return "intern";
  if (/\bmid[\s-]level\b|\bintermediate\b/.test(text)) return "mid";
  return null;
}

export type VisaFlag = "citizen_only" | "pr" | "sponsorship_offered" | "sponsorship_refused" | "not_mentioned";

export function extractVisa(description: string): VisaFlag {
  const text = description.toLowerCase();
  if (/citizen only|australian citizen|must be a citizen|citizens only/.test(text)) return "citizen_only";
  if (/no sponsorship|cannot sponsor|will not sponsor|unable to sponsor|do not offer sponsorship/.test(text)) {
    return "sponsorship_refused";
  }
  if (/sponsorship available|visa sponsorship|can sponsor|willing to sponsor|sponsorship offered/.test(text)) {
    return "sponsorship_offered";
  }
  if (/permanent resident|\bpr only\b|must be a permanent resident/.test(text)) return "pr";
  return "not_mentioned";
}

export function extractSkills(description: string) {
  const text = description.toLowerCase();
  const found = TECH.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i").test(text);
  });
  const requiredZone = text.split(/nice to have|bonus|preferred|desirable/).at(0) ?? text;
  const must = found.filter((skill) => requiredZone.includes(skill));
  const nice = found.filter((skill) => !must.includes(skill));
  return { must, nice };
}

export function extractArrangement(text: string): "remote" | "hybrid" | "onsite" | "" {
  const value = text.toLowerCase();
  if (/\bhybrid\b/.test(value)) return "hybrid";
  if (/\bremote\b|\bwork from home\b/.test(value)) return "remote";
  if (/\bon[\s-]?site\b|\bin office\b/.test(value)) return "onsite";
  return "";
}

export function needsClearance(description: string) {
  return /security clearance|\bnv1\b|\bnv2\b|baseline clearance|tspv/.test(description.toLowerCase());
}

export function sanitizeFolder(value: string) {
  const cleaned = value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/g, "");
  return cleaned || "Unknown";
}

export function stripHtml(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractRecruiter(description: string) {
  const email = description.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "";
  const ignored = /noreply|no-reply|seek\.com|linkedin\.com|jobs@/i.test(email);
  const phone = description.match(/(?:\+61|0)4\d{2}[\s-]?\d{3}[\s-]?\d{3}/)?.[0] ?? "";
  const name =
    description.match(/(?:recruiter|contact|hiring manager)\s*[:\-]\s*([A-Z][a-z]+(?:\s[A-Z][a-z]+)+)/)?.[1] ?? "";
  const profile = description.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+/)?.[0] ?? "";
  return {
    name,
    email: email && !ignored ? email : "",
    phone,
    profile,
  };
}

export function applyPathFor(url: string, easyApply: boolean) {
  const value = url.toLowerCase();
  if (value.includes("myworkdayjobs.com") || value.includes("workday")) return "workday";
  if (value.includes("greenhouse.io")) return "greenhouse";
  if (value.includes("lever.co")) return "lever";
  if (value.includes("seek.com")) return "seek_upload";
  if (value.includes("linkedin.com")) return easyApply ? "linkedin_easy" : "linkedin";
  return "external";
}

export function numbersIn(text: string) {
  return new Set(
    [...text.matchAll(/\d[\d,]*(?:\.\d+)?%?/g)].map((match) => match[0].replace(/,/g, "").replace(/%$/, "")),
  );
}

export function rephraseAddsClaims(source: string, next: string) {
  const sourceNumbers = numbersIn(source);
  for (const value of numbersIn(next)) {
    if (!sourceNumbers.has(value)) return `adds the number ${value}`;
  }
  const sourceLower = source.toLowerCase();
  const nextLower = next.toLowerCase();
  for (const skill of TECH) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i");
    if (pattern.test(nextLower) && !pattern.test(sourceLower)) return `adds ${skill}`;
  }
  return null;
}

export function json<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
