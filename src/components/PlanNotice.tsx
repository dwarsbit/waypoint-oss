import { RotateCcw, X } from "lucide-react";
import { BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import type { PlanChange } from "@/lib/use-week";
import { changeText } from "./WeekParts";

/** After planning: how much is planned, and Undo. */
export function PlanNotice({
  change,
  onDismiss,
}: {
  change: PlanChange;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="flex w-max max-w-full items-center gap-2 rounded-lg border bg-background py-1.5 pr-1.5 pl-3.5 text-[13px] shadow-[0_8px_24px_oklch(14.5%_0.008_326/14%)]"
    >
      <span className="min-w-0">{changeText(change)}</span>
      <button
        type="button"
        className={cn(BUTTON, "ml-1 inline-flex flex-none items-center gap-1.5")}
        onClick={change.undo}
      >
        <RotateCcw className="size-3.5" aria-hidden />
        {t("Undo")}
      </button>
      <button
        type="button"
        className="grid size-8 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label={t("Close")}
        title={t("Close")}
        onClick={onDismiss}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
