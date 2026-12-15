import type { Matrix } from "@/lib/matrix";
import { rephraseAddsClaims } from "@/lib/text";

export const BANK_KEYS = ["notice_period", "work_rights", "salary_wording"] as const;
const DESCRIPTION_CAP = 6000;

export const REASON_SYSTEM = [
  "You compare job posts to a fixed fact bank and return JSON only, with no markdown.",
  'Shape: {"roles":[{"roleId":"","fitNote":"","citations":[{"label":"","factId":""}],"drafts":[{"key":"","text":""}]}]}',
  "Order roles best first.",
  "fitNote is one or two sentences for the reader. It is not resume text.",
  "citations may only use fact ids from the bank, including when the job uses different words for the same work.",
  "drafts may only use keys listed as empty for that role.",
  "Draft text may only repeat claims already in the fact bank. Do not invent employers, years, tools, or numbers.",
  "Do not include a role that was not in the list.",
].join(" ");

export const CHANGE_SYSTEM = [
  "You edit one application packet and return JSON only, with no markdown.",
  'Shape: {"salary":0,"headline":"","selectedFactIds":[""],"answers":{}}',
  "selectedFactIds must be a subset of the accepted fact ids.",
  "The headline and answers must not add a tool or a number that is not already in the selected facts.",
  "Apply the user's sentence. If that would add a new claim, return the current packet unchanged.",
].join(" ");

export type Citation = { label?: string; factId?: string };
export type Draft = { key?: string; text?: string };
export type ReasonRole = { roleId?: string; fitNote?: string; citations?: Citation[]; drafts?: Draft[] };
export type ReasonReply = { roles?: ReasonRole[] };

export type ReasonRoleInput = {
  id: string;
  matrix: Matrix;
  answers: Record<string, string>;
  emptyKeys: string[];
  selectedFactIds: string[];
};

export type ReasonUpdate = {
  id: string;
  modelRank: number;
  fitNote: string;
  matrix: Matrix;
  selectedFactIds: string[];
  answers: Record<string, string>;
  droppedFacts: string[];
  droppedDrafts: string[];
};

export type ChangePatch = {
  salary?: number | null;
  headline?: string;
  selectedFactIds?: string[];
  answers?: Record<string, string>;
};

export function capDescription(text: string) {
  return text.length <= DESCRIPTION_CAP ? text : `${text.slice(0, DESCRIPTION_CAP)}…`;
}

export function parseModelJson<T>(text: string): T | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    } catch {
      return null;
    }
  }
}

export function reasonPrompt(input: {
  facts: { id: string; kind: string; text: string }[];
  roles: {
    id: string;
    title: string;
    company: string;
    description: string;
    reasons: string[];
    gaps: string[];
    empty: { key: string; prompt: string }[];
  }[];
}) {
  return JSON.stringify({
    facts: input.facts,
    roles: input.roles.map((role) => ({ ...role, description: capDescription(role.description) })),
  });
}

export function changePrompt(input: {
  message: string;
  facts: { id: string; text: string }[];
  salary: number | null;
  headline: string;
  selectedFactIds: string[];
  answers: Record<string, string>;
}) {
  return JSON.stringify(input);
}

export function applyReasoning(input: {
  reply: ReasonReply;
  acceptedIds: Set<string>;
  factText: Map<string, string>;
  roles: ReasonRoleInput[];
}): ReasonUpdate[] {
  const byId = new Map(input.roles.map((role) => [role.id, role]));
  const source = [...input.factText.values()].join("\n");
  const updates: ReasonUpdate[] = [];
  const seen = new Set<string>();
  for (const item of input.reply.roles ?? []) {
    if (!item?.roleId || seen.has(item.roleId)) continue;
    const role = byId.get(item.roleId);
    if (!role) continue;
    seen.add(item.roleId);
    const matrix: Matrix = structuredClone(role.matrix);
    const selected = new Set(role.selectedFactIds);
    const droppedFacts: string[] = [];
    for (const citation of item.citations ?? []) {
      const factId = citation?.factId?.trim() ?? "";
      if (!factId || !input.acceptedIds.has(factId)) {
        if (factId) droppedFacts.push(factId);
        continue;
      }
      selected.add(factId);
      const label = citation.label?.trim() ?? "";
      const requirement = matrix.requirements.find((entry) => entry.label.toLowerCase() === label.toLowerCase());
      if (requirement) {
        if (!requirement.factIds.includes(factId)) requirement.factIds.push(factId);
      } else if (label) {
        matrix.requirements.push({
          id: `model:${label.toLowerCase()}`,
          label,
          level: "nice",
          kind: "skill",
          factIds: [factId],
        });
      }
      if (!matrix.availableFactIds.includes(factId)) matrix.availableFactIds.push(factId);
    }
    const answers = { ...role.answers };
    const droppedDrafts: string[] = [];
    for (const draft of item.drafts ?? []) {
      const key = draft?.key?.trim() ?? "";
      const text = draft?.text?.trim() ?? "";
      if (!key || !role.emptyKeys.includes(key) || answers[key]?.trim()) {
        if (key) droppedDrafts.push(key);
        continue;
      }
      if (!text || rephraseAddsClaims(source, text)) {
        droppedDrafts.push(key);
        continue;
      }
      answers[key] = text;
    }
    const selectedFactIds = [...selected];
    matrix.selectedFactIds = selectedFactIds;
    updates.push({
      id: role.id,
      modelRank: updates.length + 1,
      fitNote: item.fitNote?.trim() ?? "",
      matrix,
      selectedFactIds,
      answers,
      droppedFacts,
      droppedDrafts,
    });
  }
  return updates;
}

export function guardChange(input: {
  patch: ChangePatch;
  acceptedIds: Set<string>;
  factText: Map<string, string>;
  current: {
    salary: number | null;
    headline: string;
    selectedFactIds: string[];
    answers: Record<string, string>;
  };
}):
  | {
      ok: true;
      salary: number | null;
      headline: string;
      selectedFactIds: string[];
      answers: Record<string, string>;
      reply: string;
      bank: Record<string, string>;
    }
  | { ok: false; reply: string } {
  const selected = input.patch.selectedFactIds ?? input.current.selectedFactIds;
  const unknown = selected.find((id) => !input.acceptedIds.has(id));
  if (unknown) return { ok: false, reply: `Left the packet as it was. Unknown fact ${unknown}.` };
  const source = selected.map((id) => input.factText.get(id) ?? "").join("\n");
  const headline = input.patch.headline?.trim() || input.current.headline;
  const headlineProblem = rephraseAddsClaims(source || input.current.headline, headline);
  if (headlineProblem) return { ok: false, reply: `Left the packet as it was. The headline ${headlineProblem}.` };
  const answers = { ...input.current.answers };
  const bank: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.patch.answers ?? {})) {
    const text = value.trim();
    if (key === "cover_letter" || key === "why_this_role") {
      const problem = rephraseAddsClaims(source || (input.current.answers[key] ?? ""), text);
      if (problem) return { ok: false, reply: `Left the packet as it was. ${key.replaceAll("_", " ")} ${problem}.` };
    }
    answers[key] = text;
    if ((BANK_KEYS as readonly string[]).includes(key)) bank[key] = text;
  }
  let salary = input.current.salary;
  if (typeof input.patch.salary === "number") {
    if (!Number.isFinite(input.patch.salary) || input.patch.salary < 0) {
      return { ok: false, reply: "Left the packet as it was. The salary was not a number." };
    }
    salary = Math.round(input.patch.salary);
  }
  return {
    ok: true,
    salary,
    headline,
    selectedFactIds: selected,
    answers,
    reply: `Proposed salary is ${salary ?? "unset"}. Headline is “${headline}”.`,
    bank,
  };
}
