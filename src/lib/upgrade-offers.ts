import type { UpgradeOffer } from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";

/** What the upgrade dialog says for each of Waypoint's features on Plus and Pro. */

export const planOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Draft a plan"),
  title: t("Get drafted plans and more with Plus"),
  sentence: t(
    "The assistant drafts the steps towards a deadline, each with the day to do it by. You check them before any is added.",
  ),
  highlight: t("Drafted plans for your deadlines in Waypoint"),
  replaces: "study",
});

export const weekOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("The assistant in Plan my week"),
  title: t("Get the assistant for your week and more with Plus"),
  sentence: t(
    "Say what your week is like, and the assistant sets your hours and moves the work. It also estimates how long things take. Planning without it stays free.",
  ),
  highlight: t("The assistant in Plan my week in Waypoint"),
  replaces: "study",
});

export const thesisOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("The assistant for your thesis"),
  title: t("Get the assistant for your thesis and more with Plus"),
  sentence: t(
    "Say what changes, and the assistant plans your chapters again. It also suggests steps for a chapter. Planning without it stays free.",
  ),
  highlight: t("The assistant for your thesis plan in Waypoint"),
  replaces: "study",
});

export const importOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Syllabus import"),
  title: t("Get syllabus import and more with Plus"),
  sentence: t(
    "Waypoint reads a course guide from a PDF or a link and adds its lectures, readings and deadlines.",
  ),
  highlight: t("Syllabus import from a PDF or a link in Waypoint"),
  replaces: "study",
});

export const feedOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Calendar feed"),
  title: t("Get the calendar feed and more with Plus"),
  sentence: t("Your deadlines in the calendar app you already use, kept up to date."),
  highlight: t("A calendar feed of your deadlines in Waypoint"),
});

export const mondayOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Monday email"),
  title: t("Get the Monday email and more with Plus"),
  sentence: t(
    "Deadlines, readings and weak spots for the week ahead, in your inbox every Monday.",
  ),
  highlight: t("A Monday email of your week in Waypoint"),
});
