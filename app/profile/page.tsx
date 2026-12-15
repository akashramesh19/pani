import { connection } from "next/server";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dryRunEnabled, getProfile, listRules, resumesDir } from "@/lib/store";

export const instant = false;

export default async function ProfilePage() {
  await connection();
  const profile = getProfile();
  const rules = listRules();
  return (
    <Shell>
      <h1 className="font-heading text-4xl tracking-tight">Profile</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Search uses your titles and locations. Rank uses years, seniority, work rights, salary floor, and remote preference. Facts, not this stack list, are the evidence on a resume.
      </p>
      <form action="/api/profile" method="post" className="mt-6 grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>You</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field name="name" label="Name" defaultValue={profile.name} />
            <Field name="email" label="Email" defaultValue={profile.email} />
            <Field name="phone" label="Phone" defaultValue={profile.phone} />
            <Field name="locationText" label="Location on the resume" defaultValue={profile.locationText} />
            <Field name="linkedinUrl" label="LinkedIn URL" defaultValue={profile.linkedinUrl} className="sm:col-span-2" />
            <Field name="titles" label="Target titles, comma separated" defaultValue={profile.targetTitles.join(", ")} className="sm:col-span-2" />
            <Field name="locations" label="Locations, comma separated" defaultValue={profile.locations.join(", ")} />
            <Field name="stack" label="Stack you want to search toward" defaultValue={profile.stack.join(", ")} />
            <label className="grid gap-2 text-sm">
              <Label>Seniority</Label>
              <select name="seniority" defaultValue={profile.seniority} className="h-8 rounded-lg border border-input bg-input/40 px-2 text-foreground">
                {["intern", "junior", "mid", "senior", "staff", "principal"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm">
              <Label>Work rights</Label>
              <select name="workRights" defaultValue={profile.workRights} className="h-8 rounded-lg border border-input bg-input/40 px-2 text-foreground">
                <option value="citizen">Citizen</option>
                <option value="pr">Permanent resident</option>
                <option value="visa_full">Visa with full work rights</option>
                <option value="visa_sponsor">Visa that needs sponsorship</option>
              </select>
            </label>
            <Field name="years" label="Years of experience" defaultValue={String(profile.years)} />
            <Field name="salaryFloor" label="Salary floor" defaultValue={String(profile.salaryFloor)} />
            <Field name="dailyCap" label="Daily cap" defaultValue={String(profile.dailyCap)} />
            <Field name="matchFloor" label="Match floor" defaultValue={String(profile.matchFloor)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remoteOnly" defaultChecked={profile.remoteOnly} />
              Remote only
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="blockClearance" defaultChecked={profile.blockClearance} />
              Hold back clearance-only roles
            </label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Do not apply</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field name="companies" label="Companies, comma separated" defaultValue={rules.filter((rule) => rule.kind === "company").map((rule) => rule.value).join(", ")} />
            <Field name="keywords" label="Keywords, comma separated" defaultValue={rules.filter((rule) => rule.kind === "keyword").map((rule) => rule.value).join(", ")} />
            <Field name="resumesDir" label="Resumes folder" defaultValue={resumesDir()} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="dryRun" defaultChecked={dryRunEnabled()} />
              Dry run. Approve fills the packet and stops before the final button.
            </label>
          </CardContent>
        </Card>
        <Button type="submit">Save profile</Button>
      </form>
    </Shell>
  );
}

function Field({ name, label, defaultValue, className = "" }: { name: string; label: string; defaultValue: string; className?: string }) {
  return (
    <label className={`grid gap-2 text-sm ${className}`}>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaultValue} />
    </label>
  );
}
