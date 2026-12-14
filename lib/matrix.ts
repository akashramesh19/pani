export type FactRef = {
  id: string;
  kind: string;
  text: string;
  status: string;
  parentId?: string;
};

export type Requirement = {
  id: string;
  label: string;
  level: "must" | "nice";
  kind: "skill" | "years" | "visa" | "domain";
  factIds: string[];
};

export type Matrix = {
  requirements: Requirement[];
  availableFactIds: string[];
  selectedFactIds: string[];
  headline: string;
};

function mentions(text: string, skill: string) {
  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i").test(text);
}

export function buildMatrix(input: {
  mustSkills: string[];
  niceSkills: string[];
  years: number | null;
  visa: string;
  facts: FactRef[];
  name: string;
}): Matrix {
  const accepted = input.facts.filter((fact) => fact.status === "accepted");
  const link = (label: string) =>
    accepted.filter((fact) => fact.kind === "skill" && mentions(fact.text, label) || mentions(fact.text, label)).map((fact) => fact.id);

  const requirements: Requirement[] = [
    ...input.mustSkills.map((skill) => ({
      id: `must:${skill}`,
      label: skill,
      level: "must" as const,
      kind: "skill" as const,
      factIds: link(skill),
    })),
    ...input.niceSkills.map((skill) => ({
      id: `nice:${skill}`,
      label: skill,
      level: "nice" as const,
      kind: "skill" as const,
      factIds: link(skill),
    })),
  ];
  if (input.years != null) {
    requirements.push({
      id: "years",
      label: `${input.years} years`,
      level: "must",
      kind: "years",
      factIds: accepted.filter((fact) => fact.kind === "role").map((fact) => fact.id),
    });
  }
  if (input.visa !== "not_mentioned") {
    requirements.push({
      id: "visa",
      label: input.visa.replaceAll("_", " "),
      level: "must",
      kind: "visa",
      factIds: [],
    });
  }

  const selected = new Set<string>();
  for (const requirement of requirements) {
    if (requirement.kind === "skill") {
      for (const id of requirement.factIds.slice(0, 2)) selected.add(id);
    }
  }
  const roleFacts = accepted.filter((fact) => fact.kind === "role").slice(0, 3);
  for (const fact of roleFacts) selected.add(fact.id);
  const bullets = accepted.filter(
    (fact) => fact.kind === "bullet" && [...selected].some((id) => fact.parentId === id || requirementMentions(requirements, fact)),
  );
  for (const fact of bullets.slice(0, 8)) selected.add(fact.id);

  const skillLine = input.mustSkills.filter((skill) => requirements.find((item) => item.label === skill)?.factIds.length).slice(0, 4);
  const headline = skillLine.length > 0 ? `${input.name} · ${skillLine.join(" · ")}` : input.name;

  return {
    requirements,
    availableFactIds: [...new Set(requirements.flatMap((item) => item.factIds))],
    selectedFactIds: [...selected],
    headline,
  };
}

function requirementMentions(requirements: Requirement[], fact: FactRef) {
  return requirements.some((item) => item.kind === "skill" && fact.text.toLowerCase().includes(item.label.toLowerCase()));
}

export function unansweredQuestions(description: string, answers: Record<string, string>) {
  const questions: { key: string; prompt: string }[] = [];
  if (/cover letter/i.test(description) && !answers.cover_letter?.trim()) {
    questions.push({ key: "cover_letter", prompt: "This post asks for a cover letter." });
  }
  if (/why (do you|this|us|our|the company)/i.test(description) && !answers.why_this_role?.trim()) {
    questions.push({ key: "why_this_role", prompt: "This post asks why you want the role." });
  }
  return questions;
}
