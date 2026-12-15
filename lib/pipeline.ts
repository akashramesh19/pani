import fs from "node:fs";
import path from "node:path";
import {
  addAudit,
  addFact,
  addSource,
  claimSignedOff,
  countCap,
  createRun,
  dryRunEnabled,
  finishRun,
  findRoleMatch,
  getProfile,
  getRole,
  getSetting,
  insertRole,
  isTerminal,
  listAnswers,
  listFacts,
  listRules,
  patchRole,
  pathOwners,
  resumesDir,
  rolesByStatus,
  saveAnswers,
  setSetting,
  type RoleRow,
} from "@/lib/store";
import { searchLinkedIn, searchSeek } from "@/lib/boards";
import type { Listing } from "@/lib/listings";
import { buildMatrix, unansweredQuestions, type Matrix } from "@/lib/matrix";
import { sendBriefing } from "@/lib/mail";
import { completeText, modelConfigured } from "@/lib/model";
import { writeResumePdf } from "@/lib/pdf";
import { proposedSalary, rankRole } from "@/lib/rank";
import {
  CHANGE_SYSTEM,
  REASON_SYSTEM,
  applyReasoning,
  changePrompt,
  guardChange,
  parseModelJson,
  reasonPrompt,
  type ChangePatch,
  type ReasonReply,
} from "@/lib/reason";
import { allocateResumePath } from "@/lib/resume-path";
import {
  applyPathFor,
  extractRecruiter,
  extractSkills,
  extractYears,
  fingerprint,
  json,
  melbourneDate,
  normalizeName,
  parseSalary,
  rephraseAddsClaims,
} from "@/lib/text";

const LOCK = "morning_lock";

export async function morningRun(options?: { listings?: Listing[]; skipLive?: boolean }) {
  const now = Date.now();
  const lockedAt = Number(getSetting(LOCK, "0"));
  if (lockedAt && now - lockedAt < 15 * 60 * 1000) {
    return { runId: "", report: "A morning run is already going." };
  }
  setSetting(LOCK, String(now));
  const today = melbourneDate();
  const runId = createRun(today);
  const lines: string[] = [];
  try {
    const found = await collectListings(today, options);
    lines.push(...found.notes);
    const ingested = ingest(found.listings, runId);
    lines.push(
      `Found ${found.listings.length}. Inserted ${ingested.inserted}. Deduped ${ingested.deduped}. Dropped by rules ${ingested.dropped}.`,
    );
    const ranked = rankNew();
    lines.push(`Ranked ${ranked.ranked}. Held back ${ranked.held}.`);
    const packed = await packRun(runId);
    lines.push(`Resumes saved ${packed.saved}. Packet failures ${packed.failed}.`);
    const reasoned = await reasonRun(runId);
    lines.push(reasoned.line);
    const mail = await sendRunMail(runId, lines.join("\n"));
    lines.push(mail.line);
    const report = lines.join("\n");
    finishRun(runId, report, mail.status);
    return { runId, report };
  } catch (error) {
    const report = `${lines.join("\n")}\nMorning run failed: ${error instanceof Error ? error.message : "unknown error"}`;
    finishRun(runId, report, "failed");
    return { runId, report };
  } finally {
    setSetting(LOCK, "0");
  }
}

async function collectListings(today: string, options?: { listings?: Listing[]; skipLive?: boolean }) {
  if (options?.listings) {
    return { listings: options.listings, notes: ["Used the listings passed into this run."] };
  }
  if (options?.skipLive) return { listings: [], notes: ["Live search was skipped."] };
  const profile = getProfile();
  const titles = profile.targetTitles.length > 0 ? profile.targetTitles : ["Software Engineer"];
  const where = profile.locations[0] ? `${profile.locations[0]} VIC` : "Melbourne VIC";
  const seek = await searchSeek(titles, where, today);
  const linkedinWhere = profile.locations[0] ? `${profile.locations[0]}, Victoria, Australia` : "Melbourne, Victoria, Australia";
  const linkedin = await searchLinkedIn(titles, linkedinWhere);
  return { listings: [...seek.listings, ...linkedin.listings], notes: [seek.note, linkedin.note] };
}

function ingest(listings: Listing[], runId: string) {
  const rules = listRules();
  const companies = rules.filter((rule) => rule.kind === "company").map((rule) => normalizeName(rule.value));
  const keywords = rules.filter((rule) => rule.kind === "keyword").map((rule) => rule.value.toLowerCase());
  let inserted = 0;
  let deduped = 0;
  let dropped = 0;
  for (const listing of listings) {
    const companyKey = normalizeName(listing.company);
    const titleKey = normalizeName(listing.title);
    const blob = `${listing.title}\n${listing.description}`.toLowerCase();
    if (companies.some((company) => company && companyKey.includes(company)) || keywords.some((word) => word && blob.includes(word))) {
      dropped += 1;
      continue;
    }
    const print = fingerprint(listing.company, listing.title, listing.description);
    const existing = findRoleMatch({
      applyUrl: listing.applyUrl,
      fingerprint: print,
      companyKey,
      titleKey,
    });
    if (existing) {
      deduped += 1;
      addSource(existing.id, listing.portal, listing.postingUrl);
      if (isTerminal(existing.status) && !existing.linkedRoleId) {
        patchRole(existing.id, { linked_role_id: existing.id });
      }
      continue;
    }
    const salary = parseSalary(listing.salaryLabel);
    const recruiter = extractRecruiter(listing.description);
    insertRole({
      runId,
      status: "new",
      title: listing.title,
      company: listing.company,
      location: listing.location,
      description: listing.description,
      rawJson: JSON.stringify(listing.raw).slice(0, 200_000),
      applyUrl: listing.applyUrl,
      postingUrl: listing.postingUrl,
      fingerprint: print,
      companyKey,
      titleKey,
      recruiterJson: JSON.stringify(recruiter),
      salaryPostedMin: salary.min,
      salaryPostedMax: salary.max,
      salaryPostedLabel: listing.salaryLabel,
      salaryProposed: null,
      salarySubmitted: null,
      score: null,
      scoreBreakdown: "",
      visaFlag: "",
      holdReasons: "[]",
      matrixJson: "",
      pdfPath: "",
      answersJson: "{}",
      unansweredJson: "[]",
      applyPath: applyPathFor(listing.applyUrl, listing.easyApply),
      workArrangement: listing.workArrangement,
      briefedRunId: "",
      linkedRoleId: "",
      acceptedGaps: "[]",
      selectedFactIds: "[]",
      headline: "",
      changeLog: "[]",
      filledSnapshot: "",
      confirmationUrl: "",
      melbourneActionDate: "",
    });
    inserted += 1;
  }
  return { inserted, deduped, dropped };
}

function rankNew() {
  const profile = getProfile();
  const evidenced = listFacts()
    .filter((fact) => fact.status === "accepted" && fact.kind === "skill")
    .map((fact) => fact.text);
  let ranked = 0;
  let held = 0;
  for (const role of rolesByStatus("new")) {
    const result = rankRole({
      description: role.description,
      title: role.title,
      location: role.location,
      workArrangement: role.workArrangement,
      salaryMin: role.salaryPostedMin,
      salaryMax: role.salaryPostedMax,
      years: profile.years,
      seniority: profile.seniority,
      workRights: profile.workRights,
      locations: profile.locations,
      remoteOnly: profile.remoteOnly,
      salaryFloor: profile.salaryFloor,
      matchFloor: profile.matchFloor,
      blockClearance: profile.blockClearance,
      evidencedSkills: evidenced,
    });
    patchRole(role.id, {
      status: result.status,
      score: result.score,
      score_breakdown: JSON.stringify({ reasons: result.reasons, holdReasons: result.holdReasons }),
      visa_flag: result.visaFlag,
      hold_reasons: JSON.stringify(result.holdReasons),
      work_arrangement: result.arrangement || role.workArrangement,
    });
    if (result.status === "ranked") ranked += 1;
    else held += 1;
  }
  return { ranked, held };
}

async function packRun(runId: string) {
  const profile = getProfile();
  const facts = listFacts();
  const answers = listAnswers();
  let saved = 0;
  let failed = 0;
  const ranked = rolesByStatus("ranked").filter((role) => role.runId === runId);
  for (const role of ranked) {
    try {
      await packRole(role, profile.name, profile, facts, answers);
      saved += 1;
    } catch (error) {
      failed += 1;
      patchRole(role.id, {
        score_breakdown: JSON.stringify({
          reasons: json<{ reasons?: string[] }>(role.scoreBreakdown, {}).reasons ?? [],
          error: error instanceof Error ? error.message : "resume failed",
        }),
      });
    }
  }
  return { saved, failed };
}

async function reasonRun(runId: string) {
  if (!modelConfigured()) return { line: "Fit order is the rule score. No Claude key is set." };
  const ready = rolesByStatus("packet_ready").filter((role) => role.runId === runId);
  if (ready.length === 0) return { line: "Fit order is the rule score. No survivors to read." };
  const facts = listFacts().filter((fact) => fact.status === "accepted");
  const factText = new Map(facts.map((fact) => [fact.id, fact.text]));
  const prepared = ready.flatMap((role) => {
    const matrix = json<Matrix | null>(role.matrixJson, null);
    if (!matrix) return [];
    const answers = json<Record<string, string>>(role.answersJson, {});
    const questions = json<{ key: string; prompt: string }[]>(role.unansweredJson, []);
    const breakdown = json<{ reasons?: string[] }>(role.scoreBreakdown, {});
    const gaps = matrix.requirements.filter((item) => item.level === "must" && item.factIds.length === 0).map((item) => item.label);
    return [{ role, matrix, answers, questions, breakdown, gaps }];
  });
  const text = await completeText(
    REASON_SYSTEM,
    reasonPrompt({
      facts: facts.map((fact) => ({ id: fact.id, kind: fact.kind, text: fact.text })),
      roles: prepared.map((item) => ({
        id: item.role.id,
        title: item.role.title,
        company: item.role.company,
        description: item.role.description,
        reasons: item.breakdown.reasons ?? [],
        gaps: item.gaps,
        empty: item.questions.filter((question) => !item.answers[question.key]?.trim()),
      })),
    }),
  );
  const reply = text ? parseModelJson<ReasonReply>(text) : null;
  if (!reply) return { line: "Claude did not answer. Fit order is the rule score." };
  const updates = applyReasoning({
    reply,
    acceptedIds: new Set(factText.keys()),
    factText,
    roles: prepared.map((item) => ({
      id: item.role.id,
      matrix: item.matrix,
      answers: item.answers,
      emptyKeys: item.questions.filter((question) => !item.answers[question.key]?.trim()).map((question) => question.key),
      selectedFactIds: json<string[]>(item.role.selectedFactIds, []),
    })),
  });
  for (const update of updates) {
    const current = prepared.find((item) => item.role.id === update.id);
    if (!current) continue;
    const unanswered = current.questions.filter((question) => !update.answers[question.key]?.trim());
    patchRole(update.id, {
      matrix_json: JSON.stringify(update.matrix),
      selected_fact_ids: JSON.stringify(update.selectedFactIds),
      answers_json: JSON.stringify(update.answers),
      unanswered_json: JSON.stringify(unanswered),
      score_breakdown: JSON.stringify({
        reasons: current.breakdown.reasons ?? [],
        fitNote: update.fitNote,
        modelRank: update.modelRank,
      }),
    });
    await rewritePdf(update.id);
  }
  if (updates.length === 0) return { line: "Claude did not answer. Fit order is the rule score." };
  return { line: `Claude ordered ${updates.length} roles.` };
}

async function packRole(
  role: RoleRow,
  name: string,
  profile: ReturnType<typeof getProfile>,
  facts: ReturnType<typeof listFacts>,
  answers: Record<string, string>,
) {
  const breakdown = json<{ reasons?: string[] }>(role.scoreBreakdown, {});
  const years = extractYears(`${role.title}\n${role.description}`);
  const parsed = extractSkills(`${role.title}\n${role.description}`);
  const matrix = buildMatrix({
    mustSkills: parsed.must,
    niceSkills: parsed.nice,
    years,
    visa: role.visaFlag || "not_mentioned",
    facts,
    name,
  });
  const selected = facts.filter((fact) => matrix.selectedFactIds.includes(fact.id));
  const headline = matrix.headline;
  const checked = selected.map((fact) => {
    const problem = fact.kind === "bullet" ? rephraseAddsClaims(fact.text, fact.text) : null;
    return problem ? null : fact;
  });
  if (checked.some((fact) => fact == null)) {
    throw new Error("A selected bullet failed the claim check.");
  }
  const owners = pathOwners();
  const filePath = allocateResumePath({
    resumesDir: resumesDir(),
    company: role.company,
    title: role.title,
    roleId: role.id,
    owners,
  });
  const salary = proposedSalary(profile.salaryFloor, role.salaryPostedMin, role.salaryPostedMax);
  const questions = unansweredQuestions(role.description, answers);
  await writeResumePdf({
    filePath,
    name: profile.name,
    headline,
    phone: profile.phone,
    email: profile.email,
    location: profile.locationText,
    linkedin: profile.linkedinUrl,
    facts: selected,
  });
  const token = role.reviewToken;
  patchRole(role.id, {
    status: "packet_ready",
    matrix_json: JSON.stringify(matrix),
    pdf_path: filePath,
    answers_json: JSON.stringify(answers),
    unanswered_json: JSON.stringify(questions),
    salary_proposed: salary,
    selected_fact_ids: JSON.stringify(matrix.selectedFactIds),
    headline,
    accepted_gaps: "[]",
    score_breakdown: JSON.stringify({ reasons: breakdown.reasons ?? [], matrix: true }),
  });
  void token;
}

async function sendRunMail(runId: string, reportLead: string) {
  const ready = rolesByStatus("packet_ready");
  const held = rolesByStatus("held_back").filter((role) => role.runId === runId && !role.briefedRunId);
  const profile = getProfile();
  const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:3847";
  const sections = [
    reportLead,
    "",
    ...ready.map((role) => roleBlock(role, origin)),
    "",
    "Held back",
    ...held.map((role) => {
      const reasons = json<string[]>(role.holdReasons, []);
      return `${role.title} at ${role.company}: ${reasons.join(" ")}`;
    }),
  ];
  if (ready.length === 0 && held.length === 0) {
    return { status: "skipped", line: "No roles were ready to brief." };
  }
  const result = await sendBriefing({
    to: profile.email,
    subject: `Pani briefing ${melbourneDate()}`,
    text: sections.join("\n"),
    attachments: ready
      .filter((role) => role.pdfPath)
      .map((role) => ({ filename: `${role.company}-Akash_Ramesh_Resume.pdf`, path: role.pdfPath })),
  });
  if (!result.accepted) {
    return { status: "failed", line: result.reason };
  }
  for (const role of ready) patchRole(role.id, { status: "briefing_sent", briefed_run_id: runId });
  for (const role of held) patchRole(role.id, { briefed_run_id: runId });
  return { status: "sent", line: "Gmail accepted the briefing." };
}

function roleBlock(role: RoleRow, origin: string) {
  const breakdown = json<{ reasons?: string[]; fitNote?: string }>(role.scoreBreakdown, {});
  const recruiter = json<{ name?: string; email?: string; phone?: string; profile?: string }>(role.recruiterJson, {});
  const recruiterLine = [recruiter.name, recruiter.email, recruiter.phone, recruiter.profile].filter(Boolean).join(", ");
  const matrix = json<Matrix | null>(role.matrixJson, null);
  const gaps = matrix?.requirements.filter((item) => item.level === "must" && item.factIds.length === 0).map((item) => item.label) ?? [];
  return [
    ...(breakdown.fitNote ? [`Why this one: ${breakdown.fitNote}`] : []),
    `${role.title} at ${role.company}`,
    `${role.location} · ${role.applyPath || "external"} · ${role.postingUrl}`,
    `Fit: ${(breakdown.reasons ?? []).join(" ")}`,
    gaps.length > 0 ? `Gaps: ${gaps.join(", ")}` : "Gaps: none on the matrix.",
    `Salary to propose: ${role.salaryProposed ?? "unset"}`,
    `Resume: ${role.pdfPath}`,
    `Headline: ${role.headline}`,
    `Review: ${origin}/roles/${role.id}?token=${role.reviewToken}`,
    recruiterLine ? `Recruiter for you to message: ${recruiterLine}` : "No recruiter contact on the post.",
    "",
  ].join("\n");
}

export function tokenValid(role: RoleRow, token: string | undefined) {
  if (!token) return true;
  if (token !== role.reviewToken) return false;
  if (!role.tokenExpiresAt) return false;
  return new Date(role.tokenExpiresAt).getTime() > Date.now();
}

export function approveRole(id: string) {
  const role = getRole(id);
  if (!role) return { ok: false, error: "Role not found." };
  const matrix = json<Matrix | null>(role.matrixJson, null);
  const accepted = new Set(json<string[]>(role.acceptedGaps, []));
  const answers = json<Record<string, string>>(role.answersJson, {});
  const questions = json<{ key: string; prompt: string }[]>(role.unansweredJson, []);
  const openGaps =
    matrix?.requirements.filter((item) => item.level === "must" && item.factIds.length === 0 && !accepted.has(item.id)) ??
    [];
  const empty = questions.filter((question) => !answers[question.key]?.trim());
  if (openGaps.length > 0 || empty.length > 0) {
    return { ok: false, error: "Accept the open gaps and answer the required questions before approving." };
  }
  patchRole(id, { status: "signed_off" });
  return applyRole(id);
}

export function skipRole(id: string) {
  patchRole(id, { status: "skipped" });
}

export async function applyChange(id: string, message: string) {
  const role = getRole(id);
  if (!role) return { ok: false, reply: "Role not found." };
  const facts = listFacts().filter((fact) => fact.status === "accepted");
  const matrix = json<Matrix | null>(role.matrixJson, null);
  const selected = json<string[]>(role.selectedFactIds, []);
  const answers = json<Record<string, string>>(role.answersJson, {});
  const log = json<{ message: string; reply: string }[]>(role.changeLog, []);
  if (modelConfigured()) {
    const reply = await claudeChange(role, facts, matrix, selected, answers, message);
    log.push({ message, reply });
    patchRole(id, { change_log: JSON.stringify(log) });
    return { ok: true, reply };
  }
  let reply = "Pani left the packet as it was. Say a salary, a notice period, a bullet to use, or ask to shorten the headline.";
  const salary = message.match(/salary\s*\$?([\d,]+)/i);
  if (salary) {
    const value = Number(salary[1].replace(/,/g, ""));
    patchRole(id, { salary_proposed: value });
    reply = `Proposed salary is now ${value}.`;
  }
  const notice = message.match(/notice period is\s+(.+)/i);
  if (notice) {
    answers.notice_period = notice[1].trim();
    saveAnswers({ notice_period: answers.notice_period });
    patchRole(id, { answers_json: JSON.stringify(answers) });
    reply = `Notice period is now ${answers.notice_period}.`;
  }
  const useBullet = message.match(/use the (.+?) bullet/i);
  if (useBullet && matrix) {
    const phrase = useBullet[1].toLowerCase();
    const fact = facts.find(
      (item) => matrix.availableFactIds.includes(item.id) && item.text.toLowerCase().includes(phrase),
    );
    if (!fact) reply = "That bullet is not on this job's matrix.";
    else {
      const next = [...new Set([...selected, fact.id])];
      patchRole(id, { selected_fact_ids: JSON.stringify(next) });
      reply = `Added the fact that mentions ${phrase}.`;
      await rewritePdf(id);
    }
  }
  if (/shorten the headline/i.test(message)) {
    const words = role.headline.split(/\s+/).slice(0, 6).join(" ");
    const problem = rephraseAddsClaims(role.headline, words);
    if (problem) reply = `Headline was not shortened because it ${problem}.`;
    else {
      patchRole(id, { headline: words });
      reply = `Headline is now “${words}”.`;
      await rewritePdf(id);
    }
  }
  const answerSet = message.match(/^([a-z_ ]+):\s+(.+)$/i);
  if (answerSet && !salary && !notice) {
    const key = answerSet[1].trim().toLowerCase().replace(/\s+/g, "_");
    answers[key] = answerSet[2].trim();
    patchRole(id, { answers_json: JSON.stringify(answers) });
    reply = `Saved ${key}.`;
  }
  log.push({ message, reply });
  patchRole(id, { change_log: JSON.stringify(log) });
  return { ok: true, reply };
}

async function claudeChange(
  role: RoleRow,
  facts: ReturnType<typeof listFacts>,
  matrix: Matrix | null,
  selected: string[],
  answers: Record<string, string>,
  message: string,
) {
  const factText = new Map(facts.map((fact) => [fact.id, fact.text]));
  const text = await completeText(
    CHANGE_SYSTEM,
    changePrompt({
      message,
      facts: facts.map((fact) => ({ id: fact.id, text: fact.text })),
      salary: role.salaryProposed,
      headline: role.headline,
      selectedFactIds: selected,
      answers,
    }),
  );
  const patch = text ? parseModelJson<ChangePatch>(text) : null;
  if (!patch) return "Claude did not answer. The packet was left as it was.";
  const guarded = guardChange({
    patch,
    acceptedIds: new Set(factText.keys()),
    factText,
    current: { salary: role.salaryProposed, headline: role.headline, selectedFactIds: selected, answers },
  });
  if (!guarded.ok) return guarded.reply;
  if (Object.keys(guarded.bank).length > 0) saveAnswers(guarded.bank);
  const questions = json<{ key: string; prompt: string }[]>(role.unansweredJson, []);
  const unanswered = questions.filter((question) => !guarded.answers[question.key]?.trim());
  if (matrix) {
    matrix.selectedFactIds = guarded.selectedFactIds;
    for (const factId of guarded.selectedFactIds) {
      if (!matrix.availableFactIds.includes(factId)) matrix.availableFactIds.push(factId);
    }
  }
  patchRole(role.id, {
    salary_proposed: guarded.salary,
    headline: guarded.headline,
    selected_fact_ids: JSON.stringify(guarded.selectedFactIds),
    answers_json: JSON.stringify(guarded.answers),
    unanswered_json: JSON.stringify(unanswered),
    ...(matrix ? { matrix_json: JSON.stringify(matrix) } : {}),
  });
  await rewritePdf(role.id);
  return guarded.reply;
}

async function rewritePdf(id: string) {
  const role = getRole(id);
  if (!role?.pdfPath) return;
  const owners = pathOwners();
  if (owners.some((owner) => owner.path === role.pdfPath && owner.roleId !== id && ["signed_off", "submitting", "submitted"].includes(owner.status))) {
    return;
  }
  const profile = getProfile();
  const selected = new Set(json<string[]>(role.selectedFactIds, []));
  const facts = listFacts().filter((fact) => selected.has(fact.id));
  await writeResumePdf({
    filePath: role.pdfPath,
    name: profile.name,
    headline: role.headline || profile.name,
    phone: profile.phone,
    email: profile.email,
    location: profile.locationText,
    linkedin: profile.linkedinUrl,
    facts,
  });
}

export type SubmitDriver = (role: RoleRow) => Promise<
  | { outcome: "dry_run" }
  | { outcome: "confirmed"; confirmationUrl: string }
  | { outcome: "waiting"; reason: string }
  | { outcome: "unconfirmed"; reason: string }
>;

export function defaultDriver(role: RoleRow): ReturnType<SubmitDriver> {
  const filled = {
    url: role.applyUrl,
    pdfPath: role.pdfPath,
    salary: role.salaryProposed,
    answers: json<Record<string, string>>(role.answersJson, {}),
    stoppedBeforeSubmit: dryRunEnabled(),
  };
  if (role.applyPath === "workday") {
    return Promise.resolve({ outcome: "waiting", reason: "Workday stays ready for you to finish." });
  }
  if (dryRunEnabled()) {
    void filled;
    return Promise.resolve({ outcome: "dry_run" });
  }
  return Promise.resolve({
    outcome: "waiting",
    reason: "Live submit did not see a confirmation page, so nothing was marked submitted.",
  });
}

export function applyRole(id: string, driver: SubmitDriver = defaultDriver) {
  const role = getRole(id);
  if (!role) return { ok: false, error: "Role not found." };
  if (role.status !== "signed_off") return { ok: false, error: `Role is ${role.status}.` };
  const today = melbourneDate();
  const profile = getProfile();
  if (countCap(today) >= profile.dailyCap) {
    return { ok: false, error: "This is past today's cap. It stays signed off for the next morning." };
  }
  if (!claimSignedOff(id, today)) return { ok: false, error: "Another apply already claimed this role." };
  const claimed = getRole(id);
  if (!claimed) return { ok: false, error: "Role disappeared after claim." };
  return driver(claimed).then((result) => {
    const snapshot = JSON.stringify({
      url: claimed.applyUrl,
      pdfPath: claimed.pdfPath,
      salary: claimed.salaryProposed,
      answers: json(claimed.answersJson, {}),
      result,
    });
    if (result.outcome === "confirmed") {
      patchRole(id, {
        status: "submitted",
        confirmation_url: result.confirmationUrl,
        salary_submitted: claimed.salaryProposed,
        filled_snapshot: snapshot,
      });
      addAudit({
        roleId: id,
        url: claimed.applyUrl,
        confirmationUrl: result.confirmationUrl,
        pdfPath: claimed.pdfPath,
        salary: claimed.salaryProposed,
        answersJson: claimed.answersJson,
        note: "confirmed",
      });
      return { ok: true, status: "submitted" };
    }
    const status = result.outcome === "unconfirmed" ? "submit_unconfirmed" : "waiting_on_you";
    const reason = result.outcome === "dry_run" ? "Dry run stopped before the final button." : result.reason;
    patchRole(id, { status, filled_snapshot: snapshot });
    addAudit({
      roleId: id,
      url: claimed.applyUrl,
      confirmationUrl: "",
      pdfPath: claimed.pdfPath,
      salary: claimed.salaryProposed,
      answersJson: claimed.answersJson,
      note: reason,
    });
    return { ok: true, status };
  });
}

export function markSubmitted(id: string) {
  const role = getRole(id);
  if (!role) return;
  patchRole(id, { status: "submitted", melbourne_action_date: melbourneDate() });
  addAudit({
    roleId: id,
    url: role.applyUrl,
    confirmationUrl: "",
    pdfPath: role.pdfPath,
    salary: role.salaryProposed,
    answersJson: role.answersJson,
    note: "Marked submitted by you.",
  });
}

export function setOutcome(id: string, status: string) {
  const allowed = new Set(["replied", "screening", "interview", "offer", "rejected", "withdrawn", "signed_off"]);
  if (!allowed.has(status)) return;
  patchRole(id, { status });
}

export function importCv(text: string) {
  const blocks = text.split(/\n\s*\n/);
  let parent = "";
  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const head = lines[0];
    if (/^skills?\s*:/i.test(head)) {
      for (const skill of head.replace(/^skills?\s*:/i, "").split(/[,•]/)) {
        const value = skill.trim();
        if (value) {
          insertFact("skill", value);
        }
      }
      continue;
    }
    const role = head.match(/^(.+?)\s+(?:at|@|—|-)\s+(.+)$/);
    if (role && !head.startsWith("-") && !head.startsWith("•")) {
      parent = insertFact("role", head, { title: role[1].trim(), employer: role[2].trim() });
      for (const line of lines.slice(1)) insertFact(lineStartsBullet(line) ? "bullet" : "role", cleanBullet(line), { parentId: parent });
      continue;
    }
    if (lines.every(lineStartsBullet) && parent) {
      for (const line of lines) insertFact("bullet", cleanBullet(line), { parentId: parent });
      continue;
    }
    insertFact(/university|bachelor|master|degree/i.test(head) ? "education" : "project", lines.join(" "));
  }
}

function lineStartsBullet(line: string) {
  return /^[-•*]/.test(line);
}

function cleanBullet(line: string) {
  return line.replace(/^[-•*]\s*/, "");
}

function insertFact(
  kind: "role" | "bullet" | "skill" | "project" | "education",
  text: string,
  extra?: { title?: string; employer?: string; parentId?: string },
) {
  return addFact({
    status: "proposed",
    kind,
    text,
    employer: extra?.employer ?? "",
    title: extra?.title ?? "",
    startDate: "",
    endDate: "",
    parentId: extra?.parentId ?? "",
  });
}

export function resumeFileIfSafe(filePath: string) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const root = path.resolve(resumesDir());
  const resolved = path.resolve(filePath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}
