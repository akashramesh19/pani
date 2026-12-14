import { connection } from "next/server";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listAnswers } from "@/lib/store";

export const instant = false;

export default async function AnswersPage() {
  await connection();
  const answers = listAnswers();
  const entries = Object.entries(answers);
  return (
    <Shell>
      <h1 className="font-heading text-4xl tracking-tight">Answer bank</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Repeated form answers are copied onto each application. A role-specific question still has to be answered on that role before Approve unlocks.
      </p>
      <form action="/api/answers" method="post" className="mt-6 grid max-w-xl gap-4">
        {entries.map(([key, value]) => (
          <label key={key} className="grid gap-2 text-sm">
            <Label htmlFor={key}>{key.replaceAll("_", " ")}</Label>
            <Input id={key} name={key} defaultValue={value} />
          </label>
        ))}
        <div className="grid gap-2 sm:grid-cols-2">
          <Input name="newKey" placeholder="new key" />
          <Input name="newValue" placeholder="new answer" />
        </div>
        <Button type="submit">Save answers</Button>
      </form>
    </Shell>
  );
}
