"use client";

/**
 * PricingSection — transparent research, lab team, and enterprise tiers
 * grounded in Protheon's actual local-first + managed-compute capabilities.
 */
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

interface Tier {
  name: string;
  tagline: string;
  monthly: number | null;
  annual: number | null;
  ctaLabel: string;
  ctaHref: string;
  featured?: boolean;
  features: string[];
}

const TIERS: Tier[] = [
  {
    name: "Open Research",
    tagline: "Everything needed for individual researchers, students, and academic labs.",
    monthly: 0,
    annual: 0,
    ctaLabel: "Launch Workspace Free",
    ctaHref: "/workspace",
    features: [
      "Unified editable DNA & RNA workspace with SHA-256 provenance history",
      "Unlimited local projects, nested folders, annotations & .gb/.dna/.fa/.csv imports",
      "6-frame amino acid & motif finder with live map highlights",
      "Keyless access to NIH Entrez, UniProtKB, InterPro, RCSB PDB & AlphaFold DB",
      "Local CHOPCHOP / CRISPR-GATE / CRISPR-P scoring & empirical docking",
      "Self-hosted FastAPI Docker backend + static Cloudflare Pages export",
    ],
  },
  {
    name: "Lab Team",
    tagline: "Managed compute orchestration and shared construct libraries for biotech teams.",
    monthly: 29,
    annual: 23,
    ctaLabel: "Start Lab Workspace",
    ctaHref: "/workspace",
    featured: true,
    features: [
      "Everything in Open Research",
      "Managed Nextflow Tower pipeline execution & live SSE telemetry",
      "Dedicated NCBI Entrez & Ensembl API throughput quotas",
      "Shared team project trees, versioned plasmids & provenance JSON exports",
      "500-position bulk AlphaMissense + VEP variant scans with priority queueing",
      "Custom restriction enzyme catalogs & vector backbone templates",
    ],
  },
  {
    name: "Enterprise & Pharma",
    tagline: "Air-gapped or VPC deployments with compliance controls and private registries.",
    monthly: null,
    annual: null,
    ctaLabel: "Explore Architecture Docs",
    ctaHref: "#documentation",
    features: [
      "Dedicated VPC / on-prem Kubernetes & Docker deployment",
      "SSO / SAML authentication, RBAC & audit log retention",
      "Private internal sequence, antibody & structure databases",
      "Custom GPU folding, docking & proprietary scoring model connectors",
      "Dedicated security review & SLA support",
    ],
  },
];

export function PricingSection() {
  const [annual, setAnnual] = useState(true);

  return (
    <section id="pricing" className="mx-auto w-full max-w-6xl px-6 py-24">
      <div className="mb-12 text-center">
        <span className="chip mb-4">PRICING</span>
        <h2 className="text-3xl font-semibold tracking-tight text-frost sm:text-4xl">
          Free for open science, built to scale with your lab
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-mist">
          Use the full unified workspace locally at $0 with public bio-libraries, or upgrade when
          your team needs managed Nextflow compute and shared registries.
        </p>

        <div className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-ink-950/10 bg-white/80 p-1">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              !annual ? "bg-glow-violet text-white" : "text-mist hover:text-frost"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              annual ? "bg-glow-violet text-white" : "text-mist hover:text-frost"
            }`}
          >
            Annual <span className="ml-1 opacity-80">(-20%)</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {TIERS.map((tier) => {
          const price = annual ? tier.annual : tier.monthly;
          return (
            <div
              key={tier.name}
              className={`glass-card flex flex-col p-7 ${
                tier.featured
                  ? "border-glow-violet/50 ring-2 ring-glow-violet/20"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-frost">{tier.name}</h3>
                {tier.featured && (
                  <span className="rounded-full bg-glow-violet/15 px-2.5 py-0.5 text-[10px] font-semibold text-glow-violet">
                    Most Popular
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-mist">{tier.tagline}</p>

              <div className="my-6 flex items-baseline gap-1">
                {price === null ? (
                  <span className="text-3xl font-semibold tracking-tight text-frost">Custom</span>
                ) : (
                  <>
                    <span className="stat-num text-4xl font-semibold tracking-tight text-frost">
                      ${price}
                    </span>
                    <span className="text-xs text-mist">
                      {price === 0 ? "forever · open source" : "/ researcher / mo"}
                    </span>
                  </>
                )}
              </div>

              <ul className="mb-7 flex-1 space-y-2.5 text-xs text-frost/90">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-glow-violet" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>

              {tier.ctaHref.startsWith("#") ? (
                <a href={tier.ctaHref} className="btn-ghost justify-center px-4 py-2.5 text-xs">
                  {tier.ctaLabel}
                </a>
              ) : (
                <Link
                  href={tier.ctaHref}
                  className={`${
                    tier.featured ? "btn-primary" : "btn-ghost"
                  } justify-center px-4 py-2.5 text-xs`}
                >
                  {tier.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
