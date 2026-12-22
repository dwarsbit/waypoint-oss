import { useState } from "react";
import {
  Chips,
  Field,
  NewProjectSheet,
  type OfflineStore,
  type PhoneProject,
} from "@scholarkit/mobile";
import type { AccountServer } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { splitYear, type Split } from "@/lib/year";
import { periodNames, SPLIT_OPTIONS, spanProblem } from "../Forms";
import { filesOf, firstYear, firstYearProblem } from "../NewDegree";

/** The first files, written to the phone's copy, which sends them to the account. */
async function fill(store: OfflineStore, files: Record<string, string>): Promise<void> {
  try {
    await store.load();
    for (const [path, source] of Object.entries(files))
      await store.writePage(path, source);
    // On the phone within a moment; opening the study plan sends what the account lacks.
    for (let wait = 0; wait < 50 && !store.saved(); wait++)
      await new Promise((done) => setTimeout(done, 100));
  } finally {
    store.close();
  }
}

/** New study plan on the phone: a name and its first year, as in the browser. */
export function NewPhoneDegree({
  server,
  openStore,
  onMade,
  onClose,
}: {
  server: Pick<AccountServer, "createProject">;
  openStore: (id: string) => OfflineStore;
  onMade: (degree: PhoneProject) => void;
  onClose: () => void;
}) {
  const [year, setYear] = useState(firstYear);
  const [split, setSplit] = useState<Split>("semesters");
  /** The year with these days, its periods split over them. */
  const change = (next: Partial<typeof year>, how = split) =>
    setYear((now) => {
      const days = { ...now, ...next };
      return {
        ...days,
        periods: spanProblem(days.starts, days.ends)
          ? []
          : splitYear(days, how, periodNames()).map((period) => ({
              ...period,
              was: null,
            })),
      };
    });
  return (
    <NewProjectSheet
      title={t("New study plan")}
      placeholder={t("Physics bachelor")}
      create={t("Create study plan")}
      check={() => firstYearProblem(year)}
      make={(name) => server.createProject(name, "online")}
      fill={(id) => fill(openStore(id), filesOf(year))}
      onMade={onMade}
      onClose={onClose}
    >
      <Field label={t("Its first year in Waypoint")}>
        <input
          className="phone-input"
          value={year.name}
          maxLength={80}
          autoComplete="off"
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <div className="phone-fields">
        <Field label={t("First day")}>
          <input
            type="date"
            className="phone-input"
            value={year.starts}
            onChange={(event) => change({ starts: event.target.value })}
          />
        </Field>
        <Field label={t("Last day")}>
          <input
            type="date"
            className="phone-input"
            value={year.ends}
            min={year.starts || undefined}
            onChange={(event) => change({ ends: event.target.value })}
          />
        </Field>
      </div>
      <div className="phone-field">
        <span className="phone-field-label">{t("Periods")}</span>
        <div className="phone-wrap-chips">
          <Chips
            label={t("Periods")}
            chosen={split}
            onChoose={(next) => {
              setSplit(next);
              change({}, next);
            }}
            chips={SPLIT_OPTIONS().map(({ value, label }) => ({ id: value, label }))}
          />
        </div>
      </div>
    </NewProjectSheet>
  );
}
