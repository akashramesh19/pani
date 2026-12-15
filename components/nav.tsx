"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["Desk", "/"],
  ["Profile", "/profile"],
  ["Facts", "/facts"],
  ["Answers", "/answers"],
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap items-center gap-1 text-sm">
      {links.map(([label, href]) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={
              active
                ? "rounded-md bg-background px-2.5 py-1 text-foreground"
                : "rounded-md px-2.5 py-1 text-muted-foreground hover:text-foreground"
            }
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
