import { connection } from "next/server";
import { Shell } from "@/components/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { listFacts } from "@/lib/store";

export const instant = false;

export default async function FactsPage() {
  await connection();
  const facts = listFacts();
  const proposed = facts.filter((fact) => fact.status === "proposed");
  const accepted = facts.filter((fact) => fact.status === "accepted");
  return (
    <Shell>
      <h1 className="font-heading text-4xl tracking-tight">Fact bank</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Paste a CV. Each block becomes a proposed fact. Nothing is used on a resume until you accept it.
      </p>
      <form action="/api/facts" method="post" className="mt-6 grid gap-3">
        <Textarea name="cv" rows={10} placeholder={"Engineer at Example\n- Shipped a Kafka pipeline\n\nSkills: TypeScript, React"} />
        <Button type="submit">Import as proposed facts</Button>
      </form>
      <section className="mt-8 grid gap-3">
        <h2 className="font-heading text-2xl">Waiting for you ({proposed.length})</h2>
        {proposed.length === 0 ? <p className="text-sm text-muted-foreground">No proposed facts.</p> : null}
        {proposed.map((fact) => (
          <Card key={fact.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{fact.kind}</CardTitle>
              <Badge variant="outline">proposed</Badge>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <p>{fact.text}</p>
              <form action={`/api/facts/${fact.id}`} method="post">
                <input type="hidden" name="status" value="accepted" />
                <Button type="submit" size="sm">Accept</Button>
              </form>
            </CardContent>
          </Card>
        ))}
      </section>
      <section className="mt-8 grid gap-3">
        <h2 className="font-heading text-2xl">Accepted ({accepted.length})</h2>
        {accepted.map((fact) => (
          <Card key={fact.id}>
            <CardContent className="flex items-start justify-between gap-3 text-sm">
              <p>
                <span className="text-muted-foreground">{fact.kind}. </span>
                {fact.text}
              </p>
              <form action={`/api/facts/${fact.id}`} method="post">
                <input type="hidden" name="status" value="proposed" />
                <Button type="submit" variant="outline" size="sm">Unaccept</Button>
              </form>
            </CardContent>
          </Card>
        ))}
      </section>
    </Shell>
  );
}
