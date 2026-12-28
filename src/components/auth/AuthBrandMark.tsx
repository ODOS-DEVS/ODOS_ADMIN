import clsx from "clsx";
import { Link } from "react-router-dom";

type AuthBrandMarkProps = {
  to?: string;
  /** "inverse" is white on the orange panel. */
  tone?: "default" | "inverse";
  size?: "md" | "lg";
};

export function AuthBrandMark({ to = "/login", tone = "default", size = "md" }: AuthBrandMarkProps) {
  const inverse = tone === "inverse";
  const content = (
    <span className="flex items-baseline gap-1.5" aria-label="ODOS admin">
      <span
        className={clsx(
          "font-display font-bold",
          size === "lg" ? "text-xl" : "text-[17px]",
          inverse ? "text-white" : "text-ink",
        )}
      >
        odos
      </span>
      <span className={clsx("text-sm", inverse ? "text-white/80" : "text-textMuted")}>admin</span>
    </span>
  );

  if (to) {
    return (
      <Link to={to} className="inline-flex rounded-control">
        {content}
      </Link>
    );
  }

  return <div className="inline-flex">{content}</div>;
}
