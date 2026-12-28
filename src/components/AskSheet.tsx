import type { ReactNode } from "react";
import { ArrowRight, LoaderCircle, X } from "lucide-react";
import {
  moreAssistantOffer,
  useAccountPlan,
  useBuyCredits,
  useUpgrade,
  type UpgradeOffer,
} from "@scholarkit/account-menu";
import { AskBar } from "@scholarkit/assistant";
import { BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { t } from "@scholarkit/i18n";
import { planNeedsPlan, planUsedUp } from "@/lib/plan";
import { weekProblem } from "@/lib/week-ask";

/** What the assistants of the Week page and the Thesis page look like. */

/** `.assistant-floating` gives its buttons the text's color. */
export const ON_PRIMARY = { color: "var(--primary-foreground)" };
export const ROW = "flex min-h-9 items-center gap-2.5 px-3 py-1.5 text-[13px]";
export const CARD = "mt-2.5 overflow-hidden rounded-lg border bg-background";

/** The bar over the foot of a page, with the question and its answer in a sheet above it. */
export function AskSheet({
  question,
  children,
  idle,
  onClose,
  value,
  onChange,
  onSend,
  onStop,
  working,
  placeholder,
}: {
  /** What was asked; null while there is nothing to show. */
  question: string | null;
  /** The answer. */
  children: ReactNode;
  /** Above the bar while there is no answer: suggestions. */
  idle?: ReactNode;
  onClose: () => void;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  working: boolean;
  placeholder: string;
}) {
  return (
    <div
      className="assistant-floating"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || question === null) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {question !== null ? (
        <section
          className="assistant-sheet"
          aria-label={t("Assistant")}
          aria-live="polite"
        >
          <header className="assistant-sheet-head">
            <span className="assistant-sheet-question">{question}</span>
            <span className="assistant-grow" />
            <button
              type="button"
              className="assistant-icon"
              aria-label={t("Close")}
              title={t("Close")}
              onClick={onClose}
            >
              <X className="size-[15px]" aria-hidden />
            </button>
          </header>
          <div className="assistant-sheet-body">{children}</div>
        </section>
      ) : (
        idle
      )}
      <AskBar
        value={value}
        onChange={onChange}
        onSend={onSend}
        onStop={onStop}
        working={working}
        placeholder={placeholder}
      />
    </div>
  );
}

/** Why an answer didn't come, with the way on: another try, a plan or credits. */
export function AskFailed({
  error,
  offer,
  onRetry,
}: {
  error: unknown;
  offer: () => UpgradeOffer;
  onRetry: () => void;
}) {
  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();
  const buyCredits = useBuyCredits();
  return (
    <>
      <p role="alert">{weekProblem(error)}</p>
      <p className="mt-2.5 flex justify-end gap-2">
        {planUsedUp(error) && buyCredits ? (
          <>
            {accountPlan === "plus" && upgrade && (
              <button
                type="button"
                className={BUTTON}
                onClick={() => upgrade(moreAssistantOffer())}
              >
                {t("Upgrade to Pro")}
              </button>
            )}
            <button
              type="button"
              className={PRIMARY_BUTTON}
              style={ON_PRIMARY}
              onClick={buyCredits}
            >
              {t("Buy credits")}
            </button>
          </>
        ) : planNeedsPlan(error) ? (
          upgrade && (
            <button
              type="button"
              className={PRIMARY_BUTTON}
              style={ON_PRIMARY}
              onClick={() => upgrade(offer())}
            >
              {t("See plans")}
            </button>
          )
        ) : (
          <button type="button" className={BUTTON} onClick={onRetry}>
            {t("Try again")}
          </button>
        )}
      </p>
    </>
  );
}

export function Working({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-muted-foreground">
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      {children}
    </p>
  );
}

export function Suggestion({
  text,
  onClick,
}: {
  text: string;
  onClick: (text: string) => void;
}) {
  return (
    <button
      type="button"
      className="max-w-full truncate rounded-full border bg-popover px-3 py-1 text-[13px] shadow-[0_2px_8px_oklch(14.5%_0.008_326/8%)] hover:bg-muted"
      onClick={() => onClick(text)}
    >
      {text}
    </button>
  );
}

/** "Thursday, this week only", from 2 h to 1 h. */
export function ChangeRow({
  mark,
  label,
  from,
  to,
}: {
  mark: ReactNode;
  label: string;
  from?: string;
  to?: string;
}) {
  return (
    <li className={ROW}>
      {mark}
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      {to !== undefined && (
        <span className="flex flex-none items-center gap-1.5 tabular-nums">
          <span className="text-muted-foreground">{from}</span>
          <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
          <span className="font-medium">{to}</span>
        </span>
      )}
    </li>
  );
}

export const Dot = ({ color }: { color: string }) => (
  <span
    className="mx-[3px] size-2 flex-none rounded-full"
    style={{ background: color }}
  />
);

/** At the end of a card's first line. */
export const CARD_BUTTON = "rounded-md px-1.5 py-0.5 font-medium hover:bg-muted";
