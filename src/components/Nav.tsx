"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Words", icon: "M5 4.5h9a4 4 0 0 1 4 4v11H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h10" },
  { href: "/today", label: "Today", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" },
  { href: "/words/new", label: "Look up", icon: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm4.5 10.5L20 20" },
  { href: "/quiz", label: "Quiz", icon: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4m0 4v.2" },
  { href: "/account", label: "Account", icon: "M12 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" },
];

/** A top bar on wide screens and a tab bar on phones. */
export function Nav() {
  const path = usePathname();
  // Single words belong to the list they came from.
  const current = links.some((link) => link.href === path) ? path : path.startsWith("/words/") || path === "/graph" ? "/" : path === "/import" ? "/account" : path;

  return (
    <>
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 pt-5 sm:pt-7">
        <Link href="/" className="font-serif text-2xl font-medium tracking-tight text-plum italic">
          commonplace
        </Link>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:absolute sm:top-6 sm:bottom-auto sm:mx-auto sm:max-w-2xl sm:border-0 sm:bg-transparent sm:px-5 sm:backdrop-blur-none"
      >
        <ul className="flex sm:justify-end sm:gap-1">
          {links.map((link) => {
            const active = current === link.href;
            return (
              <li key={link.href} className="flex-1 sm:flex-none">
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium sm:rounded-full sm:px-4 sm:py-2 sm:text-sm ${active ? "text-plum sm:bg-plum sm:text-white" : "text-muted hover:text-ink"}`}
                >
                  <svg viewBox="0 0 24 24" className="size-6 sm:hidden" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={link.icon} />
                  </svg>
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
