import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT 'Akash Ramesh',
  target_titles TEXT NOT NULL DEFAULT '[]',
  seniority TEXT NOT NULL DEFAULT 'mid',
  years INTEGER NOT NULL DEFAULT 0,
  stack TEXT NOT NULL DEFAULT '[]',
  work_rights TEXT NOT NULL DEFAULT 'visa_full',
  locations TEXT NOT NULL DEFAULT '["Melbourne"]',
  remote_only INTEGER NOT NULL DEFAULT 0,
  salary_floor INTEGER NOT NULL DEFAULT 0,
  daily_cap INTEGER NOT NULL DEFAULT 1,
  match_floor INTEGER NOT NULL DEFAULT 40,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  location_text TEXT NOT NULL DEFAULT 'Melbourne',
  linkedin_url TEXT NOT NULL DEFAULT '',
  block_clearance INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS do_not_apply (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS facts (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  kind TEXT NOT NULL,
  employer TEXT,
  title TEXT,
  start_date TEXT,
  end_date TEXT,
  text TEXT NOT NULL,
  parent_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS answers (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  melbourne_date TEXT NOT NULL,
  report TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  raw_json TEXT NOT NULL DEFAULT '{}',
  apply_url TEXT NOT NULL DEFAULT '',
  posting_url TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL,
  company_key TEXT NOT NULL,
  title_key TEXT NOT NULL,
  recruiter_json TEXT NOT NULL DEFAULT '{}',
  salary_posted_min INTEGER,
  salary_posted_max INTEGER,
  salary_posted_label TEXT,
  salary_proposed INTEGER,
  salary_submitted INTEGER,
  score INTEGER,
  score_breakdown TEXT,
  visa_flag TEXT,
  hold_reasons TEXT,
  matrix_json TEXT,
  pdf_path TEXT,
  answers_json TEXT,
  unanswered_json TEXT,
  apply_path TEXT,
  work_arrangement TEXT,
  review_token TEXT,
  token_expires_at TEXT,
  briefed_run_id TEXT,
  linked_role_id TEXT,
  accepted_gaps TEXT,
  selected_fact_ids TEXT,
  headline TEXT,
  change_log TEXT,
  filled_snapshot TEXT,
  confirmation_url TEXT,
  melbourne_action_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS roles_apply_url ON roles(apply_url) WHERE apply_url != '';
CREATE INDEX IF NOT EXISTS roles_fingerprint ON roles(fingerprint);
CREATE INDEX IF NOT EXISTS roles_company_title ON roles(company_key, title_key);
CREATE INDEX IF NOT EXISTS roles_status ON roles(status);

CREATE TABLE IF NOT EXISTS role_sources (
  role_id TEXT NOT NULL,
  portal TEXT NOT NULL,
  url TEXT NOT NULL,
  PRIMARY KEY (role_id, portal, url)
);

CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL,
  at TEXT NOT NULL,
  url TEXT,
  confirmation_url TEXT,
  pdf_path TEXT,
  salary INTEGER,
  answers_json TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

let cached: { path: string; db: DatabaseSync } | null = null;

export function databasePath() {
  return process.env.PANI_DB ?? path.join(process.cwd(), "data", "pani.sqlite");
}

export function db() {
  const file = databasePath();
  if (cached && cached.path === file) return cached.db;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec(SCHEMA);
  seed(database);
  cached = { path: file, db: database };
  return database;
}

export function closeDb() {
  cached?.db.close();
  cached = null;
}

function seed(database: DatabaseSync) {
  const profile = database.prepare("SELECT id FROM profile WHERE id = 1").get();
  if (!profile) {
    database
      .prepare(
        `INSERT INTO profile (
          id, name, target_titles, seniority, years, stack, work_rights, locations,
          remote_only, salary_floor, daily_cap, match_floor, phone, email,
          location_text, linkedin_url, block_clearance
        ) VALUES (
          1, 'Akash Ramesh', '["Software Engineer"]', 'mid', 0, '[]', 'visa_full',
          '["Melbourne"]', 0, 0, 1, 40, '', '', 'Melbourne', '', 1
        )`,
      )
      .run();
  }
  const answerCount = database.prepare("SELECT COUNT(*) AS n FROM answers").get() as { n: number };
  if (answerCount.n === 0) {
    const insert = database.prepare("INSERT INTO answers (key, value) VALUES (?, ?)");
    insert.run("notice_period", "4 weeks");
    insert.run("work_rights", "I have full work rights in Australia.");
    insert.run("salary_wording", "My expectation is the figure on this application.");
  }
  const dry = database.prepare("SELECT value FROM settings WHERE key = 'dry_run'").get();
  if (!dry) {
    database.prepare("INSERT INTO settings (key, value) VALUES ('dry_run', '1')").run();
  }
}
