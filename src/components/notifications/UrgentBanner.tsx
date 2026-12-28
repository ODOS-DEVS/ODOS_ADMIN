import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useAlertCenter } from "@/hooks/alertCenterContext";

/**
 * One line under the top bar, on every page, while something is urgent.
 * Each item can be dismissed for the rest of the day; it stays in the
 * notification panel either way.
 */
export function UrgentBanner() {
  const { bannerTasks, dismissBanner, openPanel } = useAlertCenter();
  const navigate = useNavigate();
  const task = bannerTasks[0];
  if (!task) return null;
  const more = bannerTasks.length - 1;

  return (
    <div role="region" aria-label="Urgent" className="border-b border-accentLine bg-accentSoft">
      <div className="flex min-h-11 items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
        <p className="min-w-0 flex-1 text-[13.5px] leading-5 text-ink">
          <span className="sr-only">Urgent: </span>
          {task.bannerText ?? task.title}{" "}
          <button
            type="button"
            onClick={() => navigate(task.route)}
            className="font-medium text-accentHover underline decoration-accent/40 underline-offset-2 transition-colors hover:decoration-accentHover focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
          >
            {task.cta}
          </button>
          {more > 0 ? (
            <>
              <span className="text-textMuted">{" "}or </span>
              <button
                type="button"
                onClick={() => openPanel("todo")}
                className="font-medium text-ink2 underline decoration-lineStrong underline-offset-2 hover:text-ink focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                {`see ${more} more urgent`}
              </button>
            </>
          ) : null}
        </p>
        <button
          type="button"
          onClick={() => dismissBanner(task.key)}
          aria-label="Hide this until tomorrow"
          title="Hide until tomorrow"
          className="-mr-2 grid size-8 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-accent/10 hover:text-ink max-sm:size-10"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
