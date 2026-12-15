import Link from "next/link";
import { Nav } from "@/components/nav";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 border-b border-border bg-nav">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="font-heading text-xl tracking-tight text-foreground">
            Pani
          </Link>
          <Nav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}

export function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}
