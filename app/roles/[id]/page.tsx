import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Shell, statusLabel } from "@/components/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Matrix } from "@/lib/matrix";
import { getRole, listAudits, listFacts } from "@/lib/store";
import { json } from "@/lib/text";
import { tokenValid } from "@/lib/pipeline";

export const instant = false;

export default async function RolePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const role = getRole(id);
  if (!role) notFound();
  if (query.token && !tokenValid(role, query.token)) {
    return (
      <Shell>
        <h1 className="font-heading text-4xl">This review link has expired</h1>
        <p className="mt-2 text-sm text-muted-foreground">Open the role from the desk instead.</p>
      </Shell>
    );
  }
  const matrix = json<Matrix | null>(role.matrixJson, null);
  const answers = json<Record<string, string>>(role.answersJson, {});
  const questions = json<{ key: string; prompt: string }[]>(role.unansweredJson, []);
  const accepted = new Set(json<string[]>(role.acceptedGaps, []));
  const breakdown = json<{ reasons?: string[]; fitNote?: string; modelRank?: number }>(role.scoreBreakdown, {});
  const reasons = breakdown.reasons ?? [];
  const holds = json<string[]>(role.holdReasons, []);
  const recruiter = json<{ name?: string; email?: string; phone?: string; profile?: string }>(role.recruiterJson, {});
  const log = json<{ message: string; reply: string }[]>(role.changeLog, []);
  const facts = listFacts().filter((fact) => json<string[]>(role.selectedFactIds, []).includes(fact.id));
  const audits = listAudits(role.id);
  const openGaps = matrix?.requirements.filter((item) => item.level === "must" && item.factIds.length === 0 && !accepted.has(item.id)) ?? [];
  const token = query.token ?? "";
  const canReview = role.status === "packet_ready" || role.status === "briefing_sent" || role.status === "signed_off";

  return (
    <Shell>
      <Link href="/" className="text-sm text-muted-foreground">Back to the desk</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-4xl tracking-tight">{role.title}</h1>
          <p className="text-muted-foreground">{role.company} · {role.location || "Location unset"}</p>
        </div>
        <Badge>{statusLabel(role.status)}</Badge>
      </div>
      <div className="mt-6 grid gap-4">
        <Card>
          <CardHeader><CardTitle>Fit</CardTitle></CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <p>Score {role.score ?? "unset"}{breakdown.modelRank != null ? ` · Claude rank ${breakdown.modelRank}` : ""} · visa {role.visaFlag || "unset"} · apply path {role.applyPath || "unset"}</p>
            {breakdown.fitNote ? <p>{breakdown.fitNote}</p> : null}
            <p>Proposed salary {role.salaryProposed ?? "unset"}{role.salarySubmitted != null ? ` · submitted ${role.salarySubmitted}` : ""}</p>
            <p>{reasons.join(" ")}</p>
            {holds.length > 0 ? <p>Held back: {holds.join(" ")}</p> : null}
            <a className="underline" href={role.postingUrl}>{role.postingUrl}</a>
            {role.pdfPath ? <a className="underline" href={`/roles/${role.id}/resume`}>Open {role.pdfPath}</a> : <p>No resume saved yet.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recruiter</CardTitle></CardHeader>
          <CardContent className="text-sm">
            {[recruiter.name, recruiter.email, recruiter.phone, recruiter.profile].filter(Boolean).join(" · ") || "No recruiter contact on this post. Pani will not message anyone for you."}
          </CardContent>
        </Card>
        {matrix ? (
          <Card>
            <CardHeader><CardTitle>ATS matrix</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {matrix.requirements.length === 0 ? <p>No requirements were parsed from this description.</p> : null}
              {matrix.requirements.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-2">
                  <span>{item.level === "must" ? "Must" : "Nice"} · {item.label}</span>
                  <span>{item.factIds.length > 0 ? `${item.factIds.length} facts` : accepted.has(item.id) ? "gap accepted" : "gap"}</span>
                  {item.factIds.length === 0 && !accepted.has(item.id) ? (
                    <form action={`/api/roles/${role.id}`} method="post">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="action" value="accept_gap" />
                      <input type="hidden" name="gap" value={item.id} />
                      <Button type="submit" size="sm" variant="outline">Accept gap</Button>
                    </form>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}
        {canReview ? (
          <Card>
            <CardHeader><CardTitle>Packet</CardTitle></CardHeader>
            <CardContent>
              <form action={`/api/roles/${role.id}`} method="post" className="grid gap-4">
                <input type="hidden" name="token" value={token} />
                <label className="grid gap-2 text-sm">
                  <Label htmlFor="headline">Headline</Label>
                  <Input id="headline" name="headline" defaultValue={role.headline} />
                </label>
                <label className="grid gap-2 text-sm">
                  <Label htmlFor="salary">Proposed salary</Label>
                  <Input id="salary" name="salary" defaultValue={role.salaryProposed ?? ""} />
                </label>
                {Object.entries(answers).map(([key, value]) => (
                  <label key={key} className="grid gap-2 text-sm">
                    <Label htmlFor={key}>{key.replaceAll("_", " ")}</Label>
                    <Input id={key} name={`answer:${key}`} defaultValue={value} />
                  </label>
                ))}
                {questions.map((question) => (
                  <label key={question.key} className="grid gap-2 text-sm">
                    <Label htmlFor={question.key}>{question.prompt}</Label>
                    <Textarea id={question.key} name={`answer:${question.key}`} defaultValue={answers[question.key] ?? ""} />
                  </label>
                ))}
                <div>
                  <p className="mb-2 text-sm font-medium">Bullets on this resume</p>
                  <ul className="grid gap-1 text-sm">
                    {facts.map((fact) => (
                      <li key={fact.id}>• {fact.text}</li>
                    ))}
                  </ul>
                </div>
                {openGaps.length > 0 ? <p className="text-sm">Approve stays off until you accept {openGaps.map((gap) => gap.label).join(", ")}.</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" name="action" value="save" variant="outline">Save edits</Button>
                  <Button type="submit" name="action" value="approve">Approve and apply</Button>
                  <Button type="submit" name="action" value="skip" variant="ghost">Skip</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}
        {canReview ? (
          <Card>
            <CardHeader><CardTitle>Change box</CardTitle></CardHeader>
            <CardContent>
              <form action={`/api/roles/${role.id}`} method="post" className="grid gap-3">
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="action" value="change" />
                <Textarea name="message" rows={3} placeholder="Salary 165000. Use the Kafka bullet. Notice period is 4 weeks. Shorten the headline." />
                <Button type="submit" variant="outline">Apply this change</Button>
              </form>
              <ul className="mt-4 grid gap-2 text-sm">
                {log.map((entry, index) => (
                  <li key={index}>
                    <span className="text-muted-foreground">You: {entry.message}</span>
                    <br />
                    Pani: {entry.reply}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardHeader><CardTitle>After submit</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <form action={`/api/roles/${role.id}`} method="post" className="flex flex-wrap gap-2">
              <input type="hidden" name="token" value={token} />
              {["replied", "screening", "interview", "offer", "rejected", "withdrawn"].map((status) => (
                <Button key={status} type="submit" name="action" value={`outcome:${status}`} variant="outline" size="sm">
                  {statusLabel(status)}
                </Button>
              ))}
              <Button type="submit" name="action" value="mark_submitted" variant="secondary" size="sm">Mark submitted</Button>
              <Button type="submit" name="action" value="return_to_apply" size="sm">Run apply again</Button>
            </form>
            <ul className="grid gap-1 text-sm text-muted-foreground">
              {audits.map((audit) => (
                <li key={audit.id}>{audit.at}: {audit.note} {audit.confirmation_url ? `· ${audit.confirmation_url}` : ""}</li>
              ))}
            </ul>
            {role.confirmationUrl ? <p className="text-sm">Confirmation: {role.confirmationUrl}</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Description</CardTitle></CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm leading-6">{role.description}</CardContent>
        </Card>
      </div>
    </Shell>
  );
}
