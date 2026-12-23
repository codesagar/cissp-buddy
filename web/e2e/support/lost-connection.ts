/**
 * The local test database keeps its open connections in a table that is not safe when several
 * requests arrive at once (a plain HashMap in HttpServerHandlerImpl, Firestore emulator 1.22.0). Now
 * and then it does not find a connection that is open, and answers 400 to a request that uses it.
 * Firebase then loads one small picture from Google to see whether the network works, and connects
 * again. Two journeys force such a refusal, one while the course opens and one while an answer is
 * saved, and prove that the learner loses nothing.
 *
 * One refusal in a test, with the errors it causes, is therefore the test database's fault. A
 * second refusal, or any other error, still fails the test.
 */
const refusal =
  /^HTTP 400 for http:\/\/127\.0\.0\.1:8080\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\?\S*[?&]SID=[^&\s]/;
const consequences = [
  /^Console error at \S+ Failed to load resource: the server responded with a status of 400 /,
  /^The app tried to reach https:\/\/www\.google\.com\/images\/cleardot\.gif\?/,
  /^Console error at \S+ Failed to load resource: net::ERR_FAILED$/,
];

export function withoutLostConnection(problems: string[]): string[] {
  if (problems.filter((problem) => refusal.test(problem)).length !== 1) return problems;
  const rest = [...problems];
  for (const part of [refusal, ...consequences]) {
    const found = rest.findIndex((problem) => part.test(problem));
    if (found >= 0) rest.splice(found, 1);
  }
  return rest;
}
