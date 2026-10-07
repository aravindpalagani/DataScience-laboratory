/**
 * The state a route shows while the shared document is still arriving.
 *
 * The same `skeleton` pieces the lazy-route fallback in App.jsx uses, so a cold
 * direct load looks like the app is working rather than like it is broken. That
 * matters here: this state exists precisely because a cold load used to end at
 * /not-found, and the wait has to read as ordinary loading.
 *
 * Nothing here decides that content is missing. Only the resolved pages do that.
 */
export default function RoutePending({ label = 'Loading' }) {
  return (
    <div aria-busy="true" aria-live="polite" data-testid="route-pending">
      <span className="visually-hidden">{label}</span>

      <div
        className="skeleton"
        style={{ height: 30, width: '14rem', marginBottom: '1.5rem' }}
        aria-hidden="true"
      />
      <div
        className="skeleton"
        style={{ height: 18, width: '26rem', marginBottom: '2rem' }}
        aria-hidden="true"
      />

      <div
        style={{
          display: 'grid',
          gap: 'var(--sp-6)',
          gridTemplateColumns: 'repeat(auto-fit, minmax(18rem, 1fr))',
        }}
        aria-hidden="true"
      >
        <div className="skeleton" style={{ height: 280, borderRadius: 'var(--r-lg)' }} />
        <div className="skeleton" style={{ height: 280, borderRadius: 'var(--r-lg)' }} />
      </div>
    </div>
  )
}