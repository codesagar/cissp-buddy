import type { Bank, BankAttempt, BankQuestion } from './types.ts';

/** Which practice questions belong to which lesson, and how many of them were answered. Plain functions, no page. */

type Course = {
  domains: { id: number; name: string; short: string }[];
  units: { id: string; domainId: number; objectiveIds: string[]; title: string }[];
};
/** The questions of one lesson, in the order of the file. Its page asks all of them each time. */
export const questionsOf = <Q extends Pick<BankQuestion, 'lessonId'>>(questions: Q[], lessonId: string): Q[] =>
  questions.filter((question) => question.lessonId === lessonId);
/** How many of these questions have an answer to the wording they have now. */
export function answeredCount(questions: Pick<BankQuestion, 'id' | 'version'>[], attempts: Pick<BankAttempt, 'questionId' | 'version'>[]): number {
  const given = new Set(attempts.map(({ questionId, version }) => `${questionId} ${version}`));
  return questions.filter(({ id, version }) => given.has(`${id} ${version}`)).length;
}
export type PracticeLesson = { id: string; title: string; objective: string; domainId: number; questions: number; answered: number };
/** Every lesson with practice questions, domain by domain in the order of the course. A domain without any is left out. */
export function practiceLessons(
  { questions }: Pick<Bank, 'questions'>,
  course: Course,
  attempts: Pick<BankAttempt, 'questionId' | 'version'>[],
): { domain: Course['domains'][number]; lessons: PracticeLesson[] }[] {
  return course.domains
    .map((domain) => ({
      domain,
      lessons: course.units.flatMap(({ id, title, objectiveIds, domainId }) => {
        const own = domainId === domain.id ? questionsOf(questions, id) : [];
        return own.length
          ? [{ id, title, objective: objectiveIds[0], domainId, questions: own.length, answered: answeredCount(own, attempts) }]
          : [];
      }),
    }))
    .filter(({ lessons }) => lessons.length > 0);
}
