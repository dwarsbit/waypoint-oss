import type { ReactNode } from "react";
import { Sheet } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";

/**
 * The account on the list of study plans: its plan and AI credits, bought in the App Store or
 * Google Play here, and the app's version. An open study plan has these in its own Settings.
 */
export function PhoneSettings({
  account,
  version,
  onClose,
}: {
  /** The account card and its plan's rows. */
  account: ReactNode;
  /** The app's version, for support. */
  version: string;
  onClose: () => void;
}) {
  return (
    <Sheet title={t("Settings")} closeLabel={t("Done")} onClose={onClose}>
      <h3 className="phone-section">{t("Account")}</h3>
      {account}
      <p className="phone-fine">{t("Waypoint {version}", { version })}</p>
    </Sheet>
  );
}
