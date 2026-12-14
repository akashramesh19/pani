import { redirectBack, text } from "@/lib/http";
import { listAnswers, saveAnswers } from "@/lib/store";

export async function POST(request: Request) {
  const form = await request.formData();
  const next = { ...listAnswers() };
  for (const [key, value] of form.entries()) {
    if (typeof value !== "string" || key === "newKey" || key === "newValue") continue;
    next[key] = value;
  }
  const newKey = text(form.get("newKey")).replace(/\s+/g, "_");
  const newValue = text(form.get("newValue"));
  if (newKey && newValue) next[newKey] = newValue;
  saveAnswers(next);
  return redirectBack(request, "/answers");
}
