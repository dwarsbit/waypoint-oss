// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UpgradeProvider } from "@scholarkit/account-menu";
import type { SendTurn } from "@scholarkit/assistant";
import { setUpThesis } from "@/lib/thesis";
import { newCourse } from "@/lib/year";
import { ThesisAsk } from "./ThesisAsk";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { course } = setUpThesis(
  newCourse("Year 3/Bachelor thesis.md", "Bachelor thesis", "blue"),
  {
    starts: "2027-02-01",
    due: "2027-06-18",
    handIn: "Thesis",
    supervisor: "Dr. Bakker",
    reads: 7,
    kind: "own-data",
    wordsAnHour: null,
    revise: null,
    spare: null,
    away: [],
    chapters: [{ title: "Theory", words: 2500, phase: "prepare" }],
  },
  "2027-03-15",
);

let root: Root;
let box: HTMLElement;
beforeEach(() => {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

it("opens the upgrade dialog on Free, and sends nothing", async () => {
  const send = vi.fn<SendTurn>();
  await act(async () =>
    root.render(
      <UpgradeProvider plan="free" onUpgrade={() => {}}>
        <ThesisAsk course={course} today="2027-03-15" send={send} onChange={() => {}} />
      </UpgradeProvider>,
    ),
  );
  const input = box.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      input,
      "Plan two weeks for feedback",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => box.querySelector<HTMLElement>(".assistant-send")!.click());
  expect(document.body.textContent).toContain("Get the assistant for your thesis");
  expect(send).not.toHaveBeenCalled();
});
