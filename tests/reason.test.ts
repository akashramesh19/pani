import assert from "node:assert/strict";
import test from "node:test";
import type { Matrix } from "../lib/matrix.ts";
import { applyReasoning, guardChange, parseModelJson, reasonPrompt } from "../lib/reason.ts";

const matrix = (): Matrix => ({
  requirements: [
    { id: "must:kafka", label: "kafka", level: "must", kind: "skill", factIds: [] },
    { id: "must:typescript", label: "typescript", level: "must", kind: "skill", factIds: ["fact-ts"] },
  ],
  availableFactIds: ["fact-ts"],
  selectedFactIds: ["fact-ts"],
  headline: "Akash Ramesh · typescript",
});

test("reasoning drops unknown facts, rejects new tools, and keeps a cited match", () => {
  const updates = applyReasoning({
    reply: {
      roles: [
        {
          roleId: "held-back",
          fitNote: "This role was not in the survivor list.",
        },
        {
          roleId: "role-b",
          fitNote: "Second.",
          citations: [{ label: "kafka", factId: "made-up" }],
        },
        {
          roleId: "role-a",
          fitNote: "Closest to the billing work.",
          citations: [{ label: "kafka", factId: "fact-bill" }],
          drafts: [
            { key: "cover_letter", text: "Shipped the billing API." },
            { key: "why_this_role", text: "I ran Kafka for 12 teams." },
            { key: "notice_period", text: "4 weeks" },
          ],
        },
      ],
    },
    acceptedIds: new Set(["fact-ts", "fact-bill"]),
    factText: new Map([
      ["fact-ts", "TypeScript"],
      ["fact-bill", "Shipped the billing API"],
    ]),
    roles: [
      {
        id: "role-a",
        matrix: matrix(),
        answers: { notice_period: "4 weeks" },
        emptyKeys: ["cover_letter", "why_this_role"],
        selectedFactIds: ["fact-ts"],
      },
      {
        id: "role-b",
        matrix: matrix(),
        answers: {},
        emptyKeys: [],
        selectedFactIds: ["fact-ts"],
      },
    ],
  });

  assert.deepEqual(updates.map((item) => item.id), ["role-b", "role-a"]);
  assert.equal(updates[0]?.modelRank, 1);
  assert.equal(updates[1]?.modelRank, 2);
  assert.deepEqual(updates[0]?.droppedFacts, ["made-up"]);
  assert.ok(updates[1]?.selectedFactIds.includes("fact-bill"));
  const kafka = updates[1]?.matrix.requirements.find((item) => item.label === "kafka");
  assert.deepEqual(kafka?.factIds, ["fact-bill"]);
  assert.equal(updates[1]?.answers.cover_letter, "Shipped the billing API.");
  assert.equal(updates[1]?.answers.why_this_role, undefined);
  assert.deepEqual(updates[1]?.droppedDrafts, ["why_this_role", "notice_period"]);
});

test("the reason prompt only contains the roles it is given", () => {
  const prompt = reasonPrompt({
    facts: [{ id: "fact-ts", kind: "skill", text: "TypeScript" }],
    roles: [
      {
        id: "role-a",
        title: "Engineer",
        company: "Northwind",
        description: "typescript",
        reasons: ["Stack overlap"],
        gaps: ["kafka"],
        empty: [],
      },
    ],
  });
  assert.match(prompt, /role-a/);
  assert.doesNotMatch(prompt, /held/);
});

test("a change that adds a tool is refused and a salary patch is kept", () => {
  const refused = guardChange({
    patch: { headline: "Akash Ramesh · Kafka", selectedFactIds: ["fact-bill"] },
    acceptedIds: new Set(["fact-bill"]),
    factText: new Map([["fact-bill", "Shipped the billing API"]]),
    current: {
      salary: 140000,
      headline: "Akash Ramesh",
      selectedFactIds: ["fact-bill"],
      answers: {},
    },
  });
  assert.equal(refused.ok, false);

  const kept = guardChange({
    patch: {
      salary: 165000,
      headline: "Akash Ramesh",
      selectedFactIds: ["fact-bill"],
      answers: { notice_period: "4 weeks" },
    },
    acceptedIds: new Set(["fact-bill"]),
    factText: new Map([["fact-bill", "Shipped the billing API"]]),
    current: {
      salary: 140000,
      headline: "Akash Ramesh",
      selectedFactIds: ["fact-bill"],
      answers: {},
    },
  });
  assert.equal(kept.ok, true);
  if (kept.ok) {
    assert.equal(kept.salary, 165000);
    assert.equal(kept.bank.notice_period, "4 weeks");
  }
});

test("model JSON can arrive in a fence", () => {
  const parsed = parseModelJson<{ roles: { roleId: string }[] }>("```json\n{\"roles\":[{\"roleId\":\"role-a\"}]}\n```");
  assert.equal(parsed?.roles[0]?.roleId, "role-a");
});
