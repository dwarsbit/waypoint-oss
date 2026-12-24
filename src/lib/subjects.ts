import { msg } from "@scholarkit/i18n";
import { quizSubjects, type QuizSubject } from "@scholarkit/contracts";

/**
 * A course's subject, which tells Practice in Primer how to ask its questions (the course's
 * `subject`, see docs/format.md).
 */
export const SUBJECT_LABELS: Record<QuizSubject, string> = {
  maths: msg("Maths and statistics"),
  physics: msg("Physics and engineering"),
  chemistry: msg("Chemistry"),
  biology: msg("Biology and medicine"),
  social: msg("Psychology and social sciences"),
  economics: msg("Economics and business"),
  law: msg("Law"),
  humanities: msg("Humanities and languages"),
  computing: msg("Computer science"),
  logic: msg("Logic and critical thinking"),
  general: msg("Other"),
};

export const SUBJECTS: readonly QuizSubject[] = quizSubjects;
