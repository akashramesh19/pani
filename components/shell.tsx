import Link from "next/link";

const links = [
  ["Desk", "/"],
  ["Profile", "/profile"],
  ["Facts", "/facts"],
  ["Answers", "/answers"],
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full">
      <header className="border-b border-border/80 bg-card/70">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <Link href="/" className="font-heading text-2xl tracking-tight">
            Pani
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            {links.map(([label, href]) => (
              <Link key={href} href={href} className="text-muted-foreground hover:text-foreground">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}

export function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}
