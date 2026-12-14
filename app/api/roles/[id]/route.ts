import { redirectBack, text } from "@/lib/http";
import { applyChange, applyRole, approveRole, markSubmitted, setOutcome, skipRole } from "@/lib/pipeline";
import { getRole, patchRole, saveAnswers } from "@/lib/store";
import { json } from "@/lib/text";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const form = await request.formData();
  const action = text(form.get("action"));
  const role = getRole(id);
  const back = redirectBack(request, `/roles/${id}`);
  if (!role) return back;
  const token = text(form.get("token"));
  if (token && token !== role.reviewToken) return back;

  if (action === "save" || action === "approve") {
    const answers = json<Record<string, string>>(role.answersJson, {});
    for (const [key, value] of form.entries()) {
      if (typeof value === "string" && key.startsWith("answer:")) answers[key.slice(7)] = value;
    }
    saveAnswers(answers);
    const salary = Number(text(form.get("salary")).replace(/,/g, ""));
    patchRole(id, {
      headline: text(form.get("headline")) || role.headline,
      salary_proposed: Number.isFinite(salary) ? salary : role.salaryProposed,
      answers_json: JSON.stringify(answers),
    });
  }
  if (action === "approve") await approveRole(id);
  if (action === "skip") skipRole(id);
  if (action === "change") await applyChange(id, text(form.get("message")));
  if (action === "accept_gap") {
    const gaps = json<string[]>(role.acceptedGaps, []);
    const gap = text(form.get("gap"));
    if (gap && !gaps.includes(gap)) gaps.push(gap);
    patchRole(id, { accepted_gaps: JSON.stringify(gaps) });
  }
  if (action === "mark_submitted") markSubmitted(id);
  if (action.startsWith("outcome:")) setOutcome(id, action.slice("outcome:".length));
  if (
    action === "return_to_apply" &&
    ["waiting_on_you", "submit_unconfirmed", "signed_off"].includes(getRole(id)?.status ?? "")
  ) {
    patchRole(id, { status: "signed_off" });
    await applyRole(id);
  }
  return back;
}
