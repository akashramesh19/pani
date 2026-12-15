import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { melbourneDate } from "../lib/text.ts";
import { rankRole, proposedSalary } from "../lib/rank.ts";
import { allocateResumePath } from "../lib/resume-path.ts";
import { rephraseAddsClaims, parseSalary, fingerprint } from "../lib/text.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pani-"));
process.env.PANI_DB = path.join(dir, "pani.sqlite");

test("salary parse and proposal", () => {
  assert.deepEqual(parseSalary("$140,000 – $155,000 per year"), { min: 140000, max: 155000 });
  assert.equal(proposedSalary(120000, 140000, 155000), 140000);
  assert.equal(proposedSalary(160000, 140000, 155000), 160000);
});

test("rephrase check rejects new tools and numbers", () => {
  assert.equal(rephraseAddsClaims("Shipped the billing API", "Shipped the billing API"), null);
  assert.match(rephraseAddsClaims("Shipped the billing API", "Shipped Kafka for 12 teams") ?? "", /kafka|12/);
});

test("resume paths do not overwrite a signed-off file", () => {
  const root = path.join(dir, "resumes");
  const first = allocateResumePath({
    resumesDir: root,
    company: "A/B",
    title: "Engineer",
    roleId: "role-1",
    owners: [],
  });
  const second = allocateResumePath({
    resumesDir: root,
    company: "AB",
    title: "Engineer",
    roleId: "role-2",
    owners: [{ path: first, roleId: "role-1", status: "signed_off" }],
  });
  assert.notEqual(first, second);
  assert.match(second, /Engineer/);
});

test("rank holds back years, salary, visa, and remote mismatches", () => {
  const base = {
    description: "Senior engineer. 8+ years typescript. Australian citizen only. On-site in Sydney.",
    title: "Senior Engineer",
    location: "Sydney NSW",
    workArrangement: "onsite",
    salaryMin: 90000,
    salaryMax: 100000,
    years: 3,
    seniority: "mid" as const,
    workRights: "visa_sponsor" as const,
    locations: ["Melbourne"],
    remoteOnly: true,
    salaryFloor: 150000,
    matchFloor: 10,
    blockClearance: true,
    evidencedSkills: ["typescript"],
  };
  const held = rankRole(base);
  assert.equal(held.status, "held_back");
  assert.ok(held.holdReasons.length >= 3);

  const fit = rankRole({
    ...base,
    description: "Engineer. typescript and react. Hybrid in Melbourne.",
    title: "Engineer",
    location: "Melbourne VIC",
    workArrangement: "hybrid",
    salaryMin: 160000,
    salaryMax: 180000,
    years: 5,
    workRights: "visa_full",
    remoteOnly: false,
    salaryFloor: 140000,
    matchFloor: 40,
  });
  assert.equal(fit.status, "ranked");
  assert.ok(fit.score >= 40);
});

test("morning run dedups, ranks, saves a pdf, and dry-run apply waits", async () => {
  const { closeDb } = await import("../lib/db.ts");
  const store = await import("../lib/store.ts");
  const pipeline = await import("../lib/pipeline.ts");
  store.saveProfile({
    ...store.getProfile(),
    years: 6,
    seniority: "mid",
    workRights: "visa_full",
    salaryFloor: 100000,
    matchFloor: 10,
    dailyCap: 1,
    remoteOnly: false,
    locations: ["Melbourne"],
    email: "akash@example.com",
  });
  store.setSetting("resumes_dir", path.join(dir, "resumes"));
  const previousResumes = process.env.PANI_RESUMES;
  process.env.PANI_RESUMES = path.join(dir, "from-env");
  try {
    assert.equal(store.resumesDir(), path.join(dir, "from-env"));
  } finally {
    if (previousResumes === undefined) delete process.env.PANI_RESUMES;
    else process.env.PANI_RESUMES = previousResumes;
  }
  assert.equal(store.resumesDir(), path.join(dir, "resumes"));
  store.setSetting("dry_run", "1");
  store.addFact({
    status: "accepted",
    kind: "skill",
    text: "TypeScript",
    employer: "",
    title: "",
    startDate: "",
    endDate: "",
    parentId: "",
  });
  const listing = {
    portal: "seek" as const,
    title: "Software Engineer",
    company: "Northwind",
    location: "Melbourne VIC",
    description: "Build product features with typescript and kafka. Hybrid team in Melbourne.",
    raw: { id: "1" },
    applyUrl: "https://au.seek.com/job/1",
    postingUrl: "https://au.seek.com/job/1",
    postedLabel: "today",
    postedAt: new Date().toISOString(),
    salaryLabel: "$150,000 – $170,000 per year",
    workArrangement: "hybrid",
    easyApply: false,
  };
  const first = await pipeline.morningRun({ listings: [listing, { ...listing, portal: "linkedin", postingUrl: "https://www.linkedin.com/jobs/view/1" }] });
  assert.match(first.report, /Inserted 1/);
  assert.match(first.report, /Deduped 1/);
  assert.match(first.report, /Gmail is not configured/);
  const roles = store.listRoles();
  assert.equal(roles.length, 1);
  assert.equal(roles[0]?.status, "packet_ready");
  assert.ok(roles[0]?.pdfPath.endsWith("Akash_Ramesh_Resume.pdf"));
  assert.equal(fs.existsSync(roles[0]!.pdfPath), true);
  assert.equal(fingerprint(listing.company, listing.title, listing.description), roles[0]?.fingerprint);

  const blocked = pipeline.approveRole(roles[0]!.id);
  assert.equal(blocked.ok, false);

  const matrix = JSON.parse(roles[0]!.matrixJson) as { requirements: { id: string; factIds: string[]; level: string }[] };
  for (const requirement of matrix.requirements.filter((item) => item.level === "must" && item.factIds.length === 0)) {
    const gaps = JSON.parse(store.getRole(roles[0]!.id)!.acceptedGaps) as string[];
    store.patchRole(roles[0]!.id, { accepted_gaps: JSON.stringify([...gaps, requirement.id]) });
  }
  const approved = await pipeline.approveRole(roles[0]!.id);
  assert.equal(approved.ok, true);
  assert.equal(approved.status, "waiting_on_you");
  const again = await pipeline.applyRole(roles[0]!.id);
  assert.equal(again.ok, false);

  const current = store.getRole(roles[0]!.id)!;
  store.insertRole({
    ...current,
    id: "cap-row",
    runId: current.runId,
    status: "submitted",
    applyUrl: "https://example.com/already-submitted",
    postingUrl: "https://example.com/already-submitted",
    fingerprint: `${current.fingerprint}-cap`,
    titleKey: `${current.titleKey} cap`,
    melbourneActionDate: melbourneDate(),
    linkedRoleId: "",
    briefedRunId: "",
  });
  store.patchRole(roles[0]!.id, { status: "signed_off" });
  const capped = await pipeline.applyRole(roles[0]!.id, async () => ({
    outcome: "confirmed",
    confirmationUrl: "https://example.com/thanks",
  }));
  assert.equal(capped.ok, false);

  store.saveProfile({ ...store.getProfile(), dailyCap: 2 });
  store.patchRole(roles[0]!.id, { status: "signed_off" });
  const confirmed = await pipeline.applyRole(roles[0]!.id, async () => ({
    outcome: "confirmed",
    confirmationUrl: "https://example.com/thanks",
  }));
  assert.equal(confirmed.ok, true);
  assert.equal(store.getRole(roles[0]!.id)?.status, "submitted");
  assert.equal(store.getRole(roles[0]!.id)?.confirmationUrl, "https://example.com/thanks");

  const change = await pipeline.applyChange(roles[0]!.id, "Salary 165000");
  assert.match(change.reply, /165000/);
  assert.equal(store.getRole(roles[0]!.id)?.salaryProposed, 165000);

  pipeline.importCv("Engineer at Example\n- Shipped the billing API\n\nSkills: TypeScript, React");
  const proposed = store.listFacts().filter((fact) => fact.status === "proposed");
  assert.ok(proposed.some((fact) => fact.kind === "skill" && fact.text === "TypeScript"));
  assert.ok(proposed.some((fact) => fact.kind === "bullet"));
  closeDb();
});
