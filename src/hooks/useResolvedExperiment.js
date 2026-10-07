import { useContent } from '../store/ContentContext.jsx'

/**
 * Resolves an experiment id without mistaking "not loaded yet" for "does not exist".
 *
 * WHY THIS EXISTS
 * ---------------
 * The first paint of a cold direct load comes from the localStorage cache. When
 * that cache is empty - a fresh browser, a new device, a private window - the app
 * falls back to the content that ships in the bundle. The bundled experiments do
 * NOT have the ids the published site uses: the live catalogue was written through
 * the editor and the database.
 *
 * So for a moment the app genuinely holds an experiment list in which
 * `/experiments/exp-file-formats/overview` does not exist. A page that reads that
 * as an answer redirects to /not-found, and the redirect is permanent: the real
 * experiment arrives a moment later, on a page that has already navigated away.
 *
 * That is the bug this hook exists to close. It reports the two things apart:
 *
 *   pending     the shared document has not arrived, so nothing may be concluded
 *   experiment  the record, once there is one to have
 *
 * A caller waits while `pending` is true. Only then is a missing `experiment` real
 * evidence that the id is wrong, and only then is the not-found state correct.
 *
 * In-app navigation is unaffected: by the time a visitor clicks through, the
 * document has arrived, `pending` is already false, and the lookup behaves exactly
 * as it always did.
 */
export default function useResolvedExperiment(id) {
  const { getExperimentById, contentPending } = useContent()

  return {
    experiment: getExperimentById(id),
    /*
     * True only while the answer is not yet knowable. `contentPending` is false
     * from the first render when Supabase is not configured at all, so a purely
     * local deployment never shows a spinner it cannot finish.
     */
    pending: contentPending,
    /** The experiment, or null - but only meaningful once `pending` is false. */
    resolved: !contentPending,
  }
}