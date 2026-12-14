import {
  type Seniority,
  type VisaFlag,
  type WorkRights,
  SENIORITY,
  extractArrangement,
  extractSeniority,
  extractSkills,
  extractVisa,
  extractYears,
  needsClearance,
} from "@/lib/text";

export type RankInput = {
  description: string;
  title: string;
  location: string;
  workArrangement: string;
  salaryMin: number | null;
  salaryMax: number | null;
  years: number;
  seniority: Seniority;
  workRights: WorkRights;
  locations: string[];
  remoteOnly: boolean;
  salaryFloor: number;
  matchFloor: number;
  blockClearance: boolean;
  evidencedSkills: string[];
};

export type RankResult = {
  status: "ranked" | "held_back";
  score: number;
  visaFlag: VisaFlag;
  reasons: string[];
  holdReasons: string[];
  mustSkills: string[];
  niceSkills: string[];
  arrangement: string;
};

function step(value: Seniority) {
  return SENIORITY.indexOf(value);
}

export function rankRole(input: RankInput): RankResult {
  const years = extractYears(`${input.title}\n${input.description}`);
  const seniority = extractSeniority(`${input.title}\n${input.description}`);
  const visaFlag = extractVisa(input.description);
  const skills = extractSkills(`${input.title}\n${input.description}`);
  const arrangement =
    input.workArrangement || extractArrangement(`${input.title}\n${input.location}\n${input.description}`);
  const holdReasons: string[] = [];
  const reasons: string[] = [];

  if (years != null && years > input.years + 3) {
    holdReasons.push(`Asks for ${years} years. Yours is ${input.years}.`);
  } else if (years != null) {
    reasons.push(`Experience asked: ${years} years, against your ${input.years}.`);
  } else {
    reasons.push("No year requirement was stated.");
  }

  if (seniority && step(seniority) > step(input.seniority) + 1) {
    holdReasons.push(`Seniority ${seniority} is more than one step above ${input.seniority}.`);
  } else if (seniority) {
    reasons.push(`Seniority on the post: ${seniority}.`);
  }

  if (visaFlag === "citizen_only" && input.workRights !== "citizen") {
    holdReasons.push("The post is citizen-only.");
  } else if (visaFlag === "pr" && input.workRights !== "citizen" && input.workRights !== "pr") {
    holdReasons.push("The post requires permanent residence.");
  } else if (visaFlag === "sponsorship_refused" && input.workRights === "visa_sponsor") {
    holdReasons.push("The post refuses sponsorship.");
  } else if (visaFlag === "sponsorship_offered" && input.workRights === "visa_sponsor") {
    reasons.push("Sponsorship is offered, and you need it.");
  } else if (visaFlag === "not_mentioned") {
    reasons.push("Visa wording was not mentioned.");
  } else {
    reasons.push(`Visa flag: ${visaFlag.replaceAll("_", " ")}.`);
  }

  const postedMax = input.salaryMax ?? input.salaryMin;
  if (input.salaryFloor > 0 && postedMax != null && postedMax < input.salaryFloor) {
    holdReasons.push(`Posted salary ${postedMax} is under your floor of ${input.salaryFloor}.`);
  }

  const location = input.location.toLowerCase();
  const near = input.locations.some((item) => location.includes(item.toLowerCase()));
  if (input.remoteOnly && arrangement === "onsite" && !near) {
    holdReasons.push("On-site outside your locations, and your profile is remote only.");
  }

  if (input.blockClearance && needsClearance(input.description)) {
    holdReasons.push("The post requires a clearance.");
  }

  const evidenced = new Set(input.evidencedSkills.map((skill) => skill.toLowerCase()));
  const matchedMust = skills.must.filter((skill) => evidenced.has(skill));
  const stackScore =
    skills.must.length === 0 ? 20 : Math.round((matchedMust.length / skills.must.length) * 40);
  if (skills.must.length === 0) {
    reasons.push("No required tech skills were parsed from the description.");
  } else {
    reasons.push(
      `Stack overlap ${matchedMust.length}/${skills.must.length}: ${matchedMust.join(", ") || "none evidenced"}.`,
    );
  }
  const missing = skills.must.filter((skill) => !evidenced.has(skill));
  if (missing.length > 0) reasons.push(`Required skills without a fact: ${missing.join(", ")}.`);

  let experienceScore = 25;
  if (years == null) experienceScore = 20;
  else if (Math.abs(years - input.years) <= 1) experienceScore = 40;
  else if (Math.abs(years - input.years) <= 3) experienceScore = 30;
  else experienceScore = 15;

  let visaScore = 15;
  if (visaFlag === "not_mentioned") visaScore = 10;
  if (visaFlag === "sponsorship_offered" && input.workRights === "visa_sponsor") visaScore = 30;
  if (visaFlag === "citizen_only" && input.workRights === "citizen") visaScore = 20;
  if ((visaFlag === "pr" || visaFlag === "not_mentioned") && (input.workRights === "citizen" || input.workRights === "pr" || input.workRights === "visa_full")) {
    visaScore = Math.max(visaScore, 20);
  }

  const score = experienceScore + visaScore + stackScore;
  if (score < input.matchFloor) {
    holdReasons.push(`Score ${score} is under your match floor of ${input.matchFloor}.`);
  }

  return {
    status: holdReasons.length > 0 ? "held_back" : "ranked",
    score,
    visaFlag,
    reasons,
    holdReasons,
    mustSkills: skills.must,
    niceSkills: skills.nice,
    arrangement,
  };
}

export function proposedSalary(floor: number, min: number | null, max: number | null) {
  if (min != null && min > floor && (max == null || max >= floor)) return min;
  return floor;
}
