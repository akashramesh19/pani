import { redirectBack, text } from "@/lib/http";
import { getProfile, replaceRules, saveProfile, setSetting, type Profile } from "@/lib/store";
import type { Seniority, WorkRights } from "@/lib/text";

export async function POST(request: Request) {
  const form = await request.formData();
  const current = getProfile();
  const split = (name: string) =>
    text(form.get(name))
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  const profile: Profile = {
    ...current,
    name: text(form.get("name")) || current.name,
    email: text(form.get("email")),
    phone: text(form.get("phone")),
    locationText: text(form.get("locationText")),
    linkedinUrl: text(form.get("linkedinUrl")),
    targetTitles: split("titles"),
    locations: split("locations"),
    stack: split("stack"),
    seniority: (text(form.get("seniority")) || current.seniority) as Seniority,
    workRights: (text(form.get("workRights")) || current.workRights) as WorkRights,
    years: Number(text(form.get("years")) || 0),
    salaryFloor: Number(text(form.get("salaryFloor")) || 0),
    dailyCap: Number(text(form.get("dailyCap")) || 1),
    matchFloor: Number(text(form.get("matchFloor")) || 0),
    remoteOnly: form.get("remoteOnly") === "on",
    blockClearance: form.get("blockClearance") === "on",
  };
  saveProfile(profile);
  replaceRules([
    ...split("companies").map((value) => ({ kind: "company" as const, value })),
    ...split("keywords").map((value) => ({ kind: "keyword" as const, value })),
  ]);
  const resumes = text(form.get("resumesDir"));
  if (resumes) setSetting("resumes_dir", resumes);
  setSetting("dry_run", form.get("dryRun") === "on" ? "1" : "0");
  return redirectBack(request, "/profile");
}
