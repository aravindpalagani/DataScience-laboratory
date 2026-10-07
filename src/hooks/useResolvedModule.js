import { useContent } from '../store/ContentContext.jsx'

/**
 * Resolves a module id without mistaking "not loaded yet" for "does not exist".
 *
 * The same reasoning as hooks/useResolvedExperiment.js, applied to modules.
 *
 * A cold direct load of a module URL paints from the localStorage cache first, and
 * an empty cache falls back to the bundled seed, which has no modules at all. A
 * page that read that as an answer would send a real, existing module to
 * /not-found - the module file page has to be reachable by direct link, since a
 * student is as likely to paste one as to click through to it.
 *
 * So the two states are reported separately: wait while `pending` is true, and only
 * then treat a missing module as the answer it actually is.
 */
export default function useResolvedModule(id) {
  const { modules, contentPending } = useContent()

  return {
    module: modules.find((entry) => entry.id === id) ?? null,
    pending: contentPending,
    resolved: !contentPending,
  }
}