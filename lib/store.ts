import { randomBytes, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { json, type Seniority, type WorkRights } from "@/lib/text";

export type Profile = {
  name: string;
  targetTitles: string[];
  seniority: Seniority;
  years: number;
  stack: string[];
  workRights: WorkRights;
  locations: string[];
  remoteOnly: boolean;
  salaryFloor: number;
  dailyCap: number;
  matchFloor: number;
  phone: string;
  email: string;
  locationText: string;
  linkedinUrl: string;
  blockClearance: boolean;
};

export type Fact = {
  id: string;
  status: "proposed" | "accepted";
  kind: "role" | "bullet" | "skill" | "project" | "education";
  employer: string;
  title: string;
  startDate: string;
  endDate: string;
  text: string;
  parentId: string;
};

export type RoleRow = {
  id: string;
  runId: string | null;
  status: string;
  title: string;
  company: string;
  location: string;
  description: string;
  rawJson: string;
  applyUrl: string;
  postingUrl: string;
  fingerprint: string;
  companyKey: string;
  titleKey: string;
  recruiterJson: string;
  salaryPostedMin: number | null;
  salaryPostedMax: number | null;
  salaryPostedLabel: string;
  salaryProposed: number | null;
  salarySubmitted: number | null;
  score: number | null;
  scoreBreakdown: string;
  visaFlag: string;
  holdReasons: string;
  matrixJson: string;
  pdfPath: string;
  answersJson: string;
  unansweredJson: string;
  applyPath: string;
  workArrangement: string;
  reviewToken: string;
  tokenExpiresAt: string;
  briefedRunId: string;
  linkedRoleId: string;
  acceptedGaps: string;
  selectedFactIds: string;
  headline: string;
  changeLog: string;
  filledSnapshot: string;
  confirmationUrl: string;
  melbourneActionDate: string;
  createdAt: string;
  updatedAt: string;
};

type RoleSql = {
  id: string;
  run_id: string | null;
  status: string;
  title: string;
  company: string;
  location: string;
  description: string;
  raw_json: string;
  apply_url: string;
  posting_url: string;
  fingerprint: string;
  company_key: string;
  title_key: string;
  recruiter_json: string;
  salary_posted_min: number | null;
  salary_posted_max: number | null;
  salary_posted_label: string | null;
  salary_proposed: number | null;
  salary_submitted: number | null;
  score: number | null;
  score_breakdown: string | null;
  visa_flag: string | null;
  hold_reasons: string | null;
  matrix_json: string | null;
  pdf_path: string | null;
  answers_json: string | null;
  unanswered_json: string | null;
  apply_path: string | null;
  work_arrangement: string | null;
  review_token: string | null;
  token_expires_at: string | null;
  briefed_run_id: string | null;
  linked_role_id: string | null;
  accepted_gaps: string | null;
  selected_fact_ids: string | null;
  headline: string | null;
  change_log: string | null;
  filled_snapshot: string | null;
  confirmation_url: string | null;
  melbourne_action_date: string | null;
  created_at: string;
  updated_at: string;
};

function mapRole(row: RoleSql): RoleRow {
  return {
    id: row.id,
    runId: row.run_id,
    status: row.status,
    title: row.title,
    company: row.company,
    location: row.location,
    description: row.description,
    rawJson: row.raw_json,
    applyUrl: row.apply_url,
    postingUrl: row.posting_url,
    fingerprint: row.fingerprint,
    companyKey: row.company_key,
    titleKey: row.title_key,
    recruiterJson: row.recruiter_json,
    salaryPostedMin: row.salary_posted_min,
    salaryPostedMax: row.salary_posted_max,
    salaryPostedLabel: row.salary_posted_label ?? "",
    salaryProposed: row.salary_proposed,
    salarySubmitted: row.salary_submitted,
    score: row.score,
    scoreBreakdown: row.score_breakdown ?? "",
    visaFlag: row.visa_flag ?? "",
    holdReasons: row.hold_reasons ?? "[]",
    matrixJson: row.matrix_json ?? "",
    pdfPath: row.pdf_path ?? "",
    answersJson: row.answers_json ?? "{}",
    unansweredJson: row.unanswered_json ?? "[]",
    applyPath: row.apply_path ?? "",
    workArrangement: row.work_arrangement ?? "",
    reviewToken: row.review_token ?? "",
    tokenExpiresAt: row.token_expires_at ?? "",
    briefedRunId: row.briefed_run_id ?? "",
    linkedRoleId: row.linked_role_id ?? "",
    acceptedGaps: row.accepted_gaps ?? "[]",
    selectedFactIds: row.selected_fact_ids ?? "[]",
    headline: row.headline ?? "",
    changeLog: row.change_log ?? "[]",
    filledSnapshot: row.filled_snapshot ?? "",
    confirmationUrl: row.confirmation_url ?? "",
    melbourneActionDate: row.melbourne_action_date ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getProfile(): Profile {
  const row = db().prepare("SELECT * FROM profile WHERE id = 1").get() as Record<string, unknown>;
  return {
    name: String(row.name),
    targetTitles: json<string[]>(String(row.target_titles), []),
    seniority: String(row.seniority) as Seniority,
    years: Number(row.years),
    stack: json<string[]>(String(row.stack), []),
    workRights: String(row.work_rights) as WorkRights,
    locations: json<string[]>(String(row.locations), []),
    remoteOnly: Number(row.remote_only) === 1,
    salaryFloor: Number(row.salary_floor),
    dailyCap: Number(row.daily_cap),
    matchFloor: Number(row.match_floor),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    locationText: String(row.location_text ?? ""),
    linkedinUrl: String(row.linkedin_url ?? ""),
    blockClearance: Number(row.block_clearance) === 1,
  };
}

export function saveProfile(profile: Profile) {
  db()
    .prepare(
      `UPDATE profile SET
        name = ?, target_titles = ?, seniority = ?, years = ?, stack = ?, work_rights = ?,
        locations = ?, remote_only = ?, salary_floor = ?, daily_cap = ?, match_floor = ?,
        phone = ?, email = ?, location_text = ?, linkedin_url = ?, block_clearance = ?
      WHERE id = 1`,
    )
    .run(
      profile.name,
      JSON.stringify(profile.targetTitles),
      profile.seniority,
      profile.years,
      JSON.stringify(profile.stack),
      profile.workRights,
      JSON.stringify(profile.locations),
      profile.remoteOnly ? 1 : 0,
      profile.salaryFloor,
      profile.dailyCap,
      profile.matchFloor,
      profile.phone,
      profile.email,
      profile.locationText,
      profile.linkedinUrl,
      profile.blockClearance ? 1 : 0,
    );
}

export function listRules() {
  return db().prepare("SELECT id, kind, value FROM do_not_apply ORDER BY kind, value").all() as {
    id: string;
    kind: "company" | "keyword";
    value: string;
  }[];
}

export function replaceRules(rules: { kind: "company" | "keyword"; value: string }[]) {
  const database = db();
  database.exec("DELETE FROM do_not_apply");
  const insert = database.prepare("INSERT INTO do_not_apply (id, kind, value) VALUES (?, ?, ?)");
  for (const rule of rules) {
    const value = rule.value.trim();
    if (!value) continue;
    insert.run(randomUUID(), rule.kind, value);
  }
}

export function listFacts() {
  return db()
    .prepare("SELECT * FROM facts ORDER BY created_at, id")
    .all()
    .map((row) => mapFact(row as Record<string, unknown>));
}

function mapFact(row: Record<string, unknown>): Fact {
  return {
    id: String(row.id),
    status: row.status === "accepted" ? "accepted" : "proposed",
    kind: String(row.kind) as Fact["kind"],
    employer: String(row.employer ?? ""),
    title: String(row.title ?? ""),
    startDate: String(row.start_date ?? ""),
    endDate: String(row.end_date ?? ""),
    text: String(row.text),
    parentId: String(row.parent_id ?? ""),
  };
}

export function addFact(fact: Omit<Fact, "id"> & { id?: string }) {
  const id = fact.id ?? randomUUID();
  db()
    .prepare(
      `INSERT INTO facts (id, status, kind, employer, title, start_date, end_date, text, parent_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      fact.status,
      fact.kind,
      fact.employer,
      fact.title,
      fact.startDate,
      fact.endDate,
      fact.text,
      fact.parentId,
      new Date().toISOString(),
    );
  return id;
}

export function setFactStatus(id: string, status: "proposed" | "accepted") {
  db().prepare("UPDATE facts SET status = ? WHERE id = ?").run(status, id);
}

export function listAnswers() {
  const rows = db().prepare("SELECT key, value FROM answers ORDER BY key").all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function saveAnswers(answers: Record<string, string>) {
  const statement = db().prepare(
    "INSERT INTO answers (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  for (const [key, value] of Object.entries(answers)) statement.run(key, value);
}

export function getSetting(key: string, fallback = "") {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string) {
  db()
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value);
}

export function resumesDir() {
  const fromEnv = process.env.PANI_RESUMES?.trim();
  if (fromEnv) return fromEnv;
  return getSetting("resumes_dir", path.join(os.homedir(), "Documents", "resumes"));
}

export function dryRunEnabled() {
  return getSetting("dry_run", "1") !== "0";
}

export function listRoles() {
  return (
    db()
      .prepare(
        `SELECT * FROM roles
         ORDER BY
           CASE WHEN json_extract(score_breakdown, '$.modelRank') IS NULL THEN 1 ELSE 0 END,
           CAST(json_extract(score_breakdown, '$.modelRank') AS INTEGER) ASC,
           score DESC,
           created_at DESC`,
      )
      .all() as RoleSql[]
  ).map(mapRole);
}

export function getRole(id: string) {
  const row = db().prepare("SELECT * FROM roles WHERE id = ?").get(id) as RoleSql | undefined;
  return row ? mapRole(row) : null;
}

export function rolesByStatus(status: string) {
  return (db().prepare("SELECT * FROM roles WHERE status = ?").all(status) as RoleSql[]).map(mapRole);
}

export function findRoleMatch(input: { applyUrl: string; fingerprint: string; companyKey: string; titleKey: string }) {
  const database = db();
  const byUrl = input.applyUrl
    ? (database.prepare("SELECT * FROM roles WHERE apply_url = ?").get(input.applyUrl) as RoleSql | undefined)
    : undefined;
  if (byUrl) return mapRole(byUrl);
  const byFinger = database.prepare("SELECT * FROM roles WHERE fingerprint = ?").get(input.fingerprint) as
    | RoleSql
    | undefined;
  if (byFinger) return mapRole(byFinger);
  const byTitle = database
    .prepare("SELECT * FROM roles WHERE company_key = ? AND title_key = ?")
    .get(input.companyKey, input.titleKey) as RoleSql | undefined;
  return byTitle ? mapRole(byTitle) : null;
}

export function insertRole(
  input: Omit<RoleRow, "id" | "createdAt" | "updatedAt" | "reviewToken" | "tokenExpiresAt"> & { id?: string },
) {
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();
  const token = randomBytes(24).toString("hex");
  const expires = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  db()
    .prepare(
      `INSERT INTO roles (
        id, run_id, status, title, company, location, description, raw_json, apply_url, posting_url,
        fingerprint, company_key, title_key, recruiter_json, salary_posted_min, salary_posted_max,
        salary_posted_label, salary_proposed, salary_submitted, score, score_breakdown, visa_flag,
        hold_reasons, matrix_json, pdf_path, answers_json, unanswered_json, apply_path, work_arrangement,
        review_token, token_expires_at, briefed_run_id, linked_role_id, accepted_gaps, selected_fact_ids,
        headline, change_log, filled_snapshot, confirmation_url, melbourne_action_date, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )`,
    )
    .run(
      id,
      input.runId,
      input.status,
      input.title,
      input.company,
      input.location,
      input.description,
      input.rawJson,
      input.applyUrl,
      input.postingUrl,
      input.fingerprint,
      input.companyKey,
      input.titleKey,
      input.recruiterJson,
      input.salaryPostedMin,
      input.salaryPostedMax,
      input.salaryPostedLabel,
      input.salaryProposed,
      input.salarySubmitted,
      input.score,
      input.scoreBreakdown,
      input.visaFlag,
      input.holdReasons,
      input.matrixJson,
      input.pdfPath,
      input.answersJson,
      input.unansweredJson,
      input.applyPath,
      input.workArrangement,
      token,
      expires,
      input.briefedRunId,
      input.linkedRoleId,
      input.acceptedGaps,
      input.selectedFactIds,
      input.headline,
      input.changeLog,
      input.filledSnapshot,
      input.confirmationUrl,
      input.melbourneActionDate,
      now,
      now,
    );
  return id;
}

export function patchRole(id: string, fields: Record<string, string | number | null>) {
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const assignments = keys.map((key) => `${key} = ?`).join(", ");
  db()
    .prepare(`UPDATE roles SET ${assignments}, updated_at = ? WHERE id = ?`)
    .run(...keys.map((key) => fields[key]), new Date().toISOString(), id);
}

export function addSource(roleId: string, portal: string, url: string) {
  db()
    .prepare("INSERT OR IGNORE INTO role_sources (role_id, portal, url) VALUES (?, ?, ?)")
    .run(roleId, portal, url);
}

export function listSources(roleId: string) {
  return db().prepare("SELECT portal, url FROM role_sources WHERE role_id = ?").all(roleId) as {
    portal: string;
    url: string;
  }[];
}

export function pathOwners() {
  return (db().prepare("SELECT id, pdf_path, status FROM roles WHERE pdf_path != ''").all() as {
    id: string;
    pdf_path: string;
    status: string;
  }[]).map((row) => ({ roleId: row.id, path: row.pdf_path, status: row.status }));
}

export function createRun(melbourne: string) {
  const id = randomUUID();
  db()
    .prepare("INSERT INTO runs (id, started_at, melbourne_date, report, email_status) VALUES (?, ?, ?, '', 'pending')")
    .run(id, new Date().toISOString(), melbourne);
  return id;
}

export function finishRun(id: string, report: string, emailStatus: string) {
  db()
    .prepare("UPDATE runs SET finished_at = ?, report = ?, email_status = ? WHERE id = ?")
    .run(new Date().toISOString(), report, emailStatus, id);
}

export function latestRun() {
  return (
    (db().prepare("SELECT * FROM runs ORDER BY started_at DESC LIMIT 1").get() as
      | { id: string; report: string; email_status: string; melbourne_date: string; started_at: string }
      | undefined) ?? null
  );
}

export function addAudit(input: {
  roleId: string;
  url: string;
  confirmationUrl: string;
  pdfPath: string;
  salary: number | null;
  answersJson: string;
  note: string;
}) {
  db()
    .prepare(
      `INSERT INTO audits (id, role_id, at, url, confirmation_url, pdf_path, salary, answers_json, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      input.roleId,
      new Date().toISOString(),
      input.url,
      input.confirmationUrl,
      input.pdfPath,
      input.salary,
      input.answersJson,
      input.note,
    );
}

export function listAudits(roleId: string) {
  return db().prepare("SELECT * FROM audits WHERE role_id = ? ORDER BY at DESC").all(roleId) as {
    id: string;
    at: string;
    url: string | null;
    confirmation_url: string | null;
    pdf_path: string | null;
    salary: number | null;
    answers_json: string | null;
    note: string | null;
  }[];
}

export function countCap(melbourne: string) {
  const row = db()
    .prepare(
      "SELECT COUNT(*) AS n FROM roles WHERE status IN ('submitting', 'submitted') AND melbourne_action_date = ?",
    )
    .get(melbourne) as { n: number };
  return row.n;
}

export function claimSignedOff(id: string, melbourne: string) {
  const result = db()
    .prepare(
      "UPDATE roles SET status = 'submitting', melbourne_action_date = ?, updated_at = ? WHERE id = ? AND status = 'signed_off'",
    )
    .run(melbourne, new Date().toISOString(), id);
  return result.changes === 1;
}

const TERMINAL = new Set(["submitted", "skipped", "rejected", "withdrawn"]);

export function isTerminal(status: string) {
  return TERMINAL.has(status);
}
