import Link from "next/link";
import { connection } from "next/server";
import { Shell, statusLabel } from "@/components/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { latestRun, listRoles, getProfile, dryRunEnabled, resumesDir } from "@/lib/store";
import { json } from "@/lib/text";

export const instant = false;

export default async function HomePage() {
  await connection();
  const profile = getProfile();
  const roles = listRoles();
  const run = latestRun();
  const ready = roles.filter((role) => role.status === "packet_ready" || role.status === "briefing_sent" || role.status === "signed_off");
  return (
    <Shell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Melbourne morning desk</p>
            <h1 className="font-heading text-4xl tracking-tight">Today’s roles</h1>
          </div>
          <form action="/api/morning" method="post">
            <Button type="submit">Run this morning</Button>
          </form>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Latest run</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm leading-6">
            {run?.report || "No morning run yet. Set your profile, accept facts from your CV, then run the morning search."}
          </CardContent>
        </Card>
        <p className="text-sm text-muted-foreground">
          Dry run is {dryRunEnabled() ? "on, so Approve stops before the final button" : "off"}. Resumes save under {resumesDir()}.{" "}
          {profile.years === 0 ? "Your years are still 0, so posts asking for more than 3 years are held back." : `Matching against ${profile.years} years.`}
        </p>
        <div className="grid gap-3">
          {roles.length === 0 ? (
            <Card>
              <CardContent className="text-sm text-muted-foreground">Nothing in the tracker yet.</CardContent>
            </Card>
          ) : (
            roles.map((role) => {
              const reasons = json<string[]>(role.holdReasons, []);
              const breakdown = json<{ fitNote?: string; modelRank?: number }>(role.scoreBreakdown, {});
              return (
                <Link key={role.id} href={`/roles/${role.id}`} className="block">
                  <Card className="transition hover:bg-muted/40">
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-lg">
                          {role.title} · {role.company}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">
                          {role.location || "Location unset"} {role.score != null ? `· score ${role.score}` : ""}
                          {breakdown.modelRank != null ? ` · Claude rank ${breakdown.modelRank}` : ""}
                        </p>
                      </div>
                      <Badge variant={role.status === "held_back" ? "outline" : "secondary"}>{statusLabel(role.status)}</Badge>
                    </CardHeader>
                    {breakdown.fitNote || reasons.length > 0 ? (
                      <CardContent className="text-sm">
                        {breakdown.fitNote ? <p>{breakdown.fitNote}</p> : null}
                        {reasons.length > 0 ? <p>{reasons.join(" ")}</p> : null}
                      </CardContent>
                    ) : null}
                  </Card>
                </Link>
              );
            })
          )}
        </div>
        {ready.length > 0 ? (
          <p className="text-sm">
            {ready.length} role{ready.length === 1 ? " is" : "s are"} still ready to review. The briefing email uses the same pages.
          </p>
        ) : null}
      </div>
    </Shell>
  );
}
