"use client";

import Link from "next/link";
import { ArrowRight, Dna, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";

const NAV_LINKS = [
  { href: "#showcase", label: "Workings" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#architecture", label: "Architecture" },
  { href: "#documentation", label: "Documentation" },
  { href: "#pricing", label: "Pricing" },
];

export function LandingNav() {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-ink-950/8 bg-white/75 backdrop-blur-lg">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-3">
        <Link href="/" className="flex items-center gap-2 text-frost">
          <Dna className="h-5 w-5 text-glow-violet" strokeWidth={2.2} />
          <span className="text-base font-semibold tracking-tight">Protheon</span>
        </Link>

        <nav aria-label="Landing navigation" className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-xs font-medium text-mist transition-colors duration-200 hover:text-frost"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              title={`Signed in as ${user.email} — click to sign out`}
              className="btn-ghost hidden items-center gap-1.5 px-3.5 py-1.5 text-xs sm:inline-flex"
            >
              <span>{user.name.split(" ")[0]}</span>
              <LogOut className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Link href="/login" className="btn-ghost hidden px-4 py-1.5 text-xs sm:inline-flex">
              Sign in
            </Link>
          )}
          <Link href="/workspace" className="btn-primary px-4 py-1.5 text-xs whitespace-nowrap">
            Open Workspace
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}
