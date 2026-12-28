import { useRef } from "react";
import type { OfflineStore, PhoneProject } from "@scholarkit/mobile";
import type { AccountServer } from "@scholarkit/editor/lib/account";
import { writeSetupNext } from "@/lib/setup";
import type { CalendarFetcher } from "@/lib/use-platform";
import { setupFiles } from "../Setup";
import { PhoneSetup } from "./PhoneSetup";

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

/** New study plan on the phone: what you study and your courses, as in the browser. */
export function NewPhoneDegree({
  server,
  openStore,
  calendar,
  onMade,
  onClose,
}: {
  server: Pick<AccountServer, "createProject">;
  openStore: (id: string) => OfflineStore;
  calendar?: CalendarFetcher;
  onMade: (degree: PhoneProject) => void;
  onClose: () => void;
}) {
  // Made, but its files weren't written: trying again doesn't make a second one.
  const made = useRef<PhoneProject | null>(null);
  return (
    <PhoneSetup
      calendar={calendar}
      onCreate={async (name, studies, courses, next) => {
        made.current ??= await server.createProject(name, "online");
        await fill(openStore(made.current.id), setupFiles(studies, courses));
        writeSetupNext(made.current.id, next);
        onMade(made.current);
      }}
      // Made already: closing opens it as far as it got.
      onClose={() => (made.current ? onMade(made.current) : onClose())}
    />
  );
}
