import { AuthBrandMark } from "@/components/auth/AuthBrandMark";

type AuthShowcasePanelProps = {
  description: string;
  environmentLabel: string;
  brandLinkTo?: string;
};

/**
 * The left half of the auth screens: solid ODOS orange, the wordmark, one
 * factual sentence and which environment this is. The cropped lowercase
 * wordmark behind it is the one decorative move.
 */
export function AuthShowcasePanel({ description, environmentLabel, brandLinkTo }: AuthShowcasePanelProps) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden bg-accent px-10 py-9 text-white xl:px-12">
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-12 -left-4 select-none font-display text-[260px] font-bold leading-none text-white/[.12]"
      >
        odos
      </span>

      <div className="relative">
        <AuthBrandMark to={brandLinkTo} tone="inverse" size="lg" />
      </div>

      <div className="relative mb-40">
        <p className="max-w-[28ch] font-display text-xl leading-7 text-white">{description}</p>
        <p className="mt-4 flex items-center gap-2 text-[12.5px] text-white/80">
          <span className="size-1.5 rounded-full bg-white" aria-hidden />
          {environmentLabel === "Local" ? "Local environment" : environmentLabel}
        </p>
      </div>
    </div>
  );
}
