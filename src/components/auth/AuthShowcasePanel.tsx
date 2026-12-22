import { AuthBrandMark } from "@/components/auth/AuthBrandMark";

type AuthShowcasePanelProps = {
  description: string;
  environmentLabel: string;
  brandLinkTo?: string;
};

function apiHostLabel() {
  const base = String(import.meta.env.VITE_API_BASE_URL ?? "").trim();
  if (!base || base.startsWith("/")) {
    return `${base || "/api"} on this host`;
  }
  try {
    return new URL(base).host;
  } catch {
    return base;
  }
}

/**
 * The left panel of the auth screens: ink, the wordmark, one sentence that
 * matches the state of the form beside it, and plain facts about which
 * backend this build talks to. Orange stays on the primary button.
 */
export function AuthShowcasePanel({ description, environmentLabel, brandLinkTo }: AuthShowcasePanelProps) {
  const facts = [
    { label: "Environment", value: environmentLabel },
    { label: "API", value: apiHostLabel() },
    { label: "Build", value: import.meta.env.MODE },
  ];

  return (
    <div className="flex h-full flex-col justify-between bg-ink px-10 py-9 text-white xl:px-12">
      <div className="flex items-center gap-2">
        <AuthBrandMark to={brandLinkTo} tone="inverse" size="lg" />
        <span className="size-1.5 rounded-full bg-accent" aria-hidden />
      </div>

      <div>
        <p className="max-w-[30ch] font-display text-xl leading-8 text-white">{description}</p>
        <dl className="mt-8 grid max-w-sm grid-cols-[6.5rem_minmax(0,1fr)] gap-y-1.5 border-t border-white/15 pt-4 text-[12.5px]">
          {facts.map((fact) => (
            <div key={fact.label} className="contents">
              <dt className="text-white/55">{fact.label}</dt>
              <dd className="truncate font-mono text-white/85">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
