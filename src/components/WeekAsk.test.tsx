// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UpgradeProvider } from "@scholarkit/account-menu";
import type { SendTurn } from "@scholarkit/assistant";
import type { Week, WeekControl } from "@/lib/use-week";
import { WeekAsk } from "./WeekAsk";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const week = {
  monday: "2027-03-15",
  days: [],
  planned: [],
  left: [],
  work: [],
} as unknown as Week;
const control = { study: {}, change: null } as unknown as WeekControl;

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
        <WeekAsk
          week={week}
          control={control}
          courses={[]}
          deadlines={[]}
          today="2027-03-15"
          send={send}
          onSteps={() => {}}
        />
      </UpgradeProvider>,
    ),
  );
  const input = box.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      input,
      "Keep Thursday light",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => box.querySelector<HTMLElement>(".assistant-send")!.click());
  expect(document.body.textContent).toContain("Get the assistant for your week");
  expect(send).not.toHaveBeenCalled();
});
