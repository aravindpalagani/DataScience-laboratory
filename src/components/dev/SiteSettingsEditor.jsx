import { useEffect, useState } from 'react'

import { useContent } from '../../store/ContentContext.jsx'
import { hasErrors, summarise, validateSite } from '../../lib/validation.js'
import { isRemoteAsset } from '../../lib/assets.js'
import { useUnsavedChangesWarning } from '../../store/toast.jsx'
import PhotoPicker from './PhotoPicker.jsx'
import { TextField } from './fields.jsx'
import Icon from '../Icon.jsx'

const LOGO_KEYS = ['universityName', 'universityNameDisplay', 'labName', 'labNameDisplay', 'subjectCodeLabel', 'subjectCode', 'location', 'portalLabel']

/**
 * Site settings.
 *
 * Edits the institutional copy that already exists on the page - university
 * name, laboratory name, subject code, location and the portal label - plus the
 * logo. The rendering components are untouched; they read the same values.
 */
export default function SiteSettingsEditor({ onSaved }) {
  const { site, saveSite, resetToDefaults } = useContent()

  const [draft, setDraft] = useState(site)
  const [errors, setErrors] = useState({})
  const [logoKey, setLogoKey] = useState(null)

  // Re-sync when the stored values change underneath us (e.g. after a restore).
  useEffect(() => setDraft(site), [site])

  const dirty = LOGO_KEYS.some((key) => (draft[key] ?? '') !== (site[key] ?? '')) ||
    draft.logo?.src !== site.logo?.src ||
    draft.logo?.alt !== site.logo?.alt

  useUnsavedChangesWarning(dirty, 'You have unsaved site changes.')

  const setField = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }))
    // Clear a field's error as soon as it is edited.
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }

  const setLogo = (dataUrl) => {
    setDraft((current) => ({
      ...current,
      logo: { ...current.logo, src: dataUrl, alt: current.logo?.alt || 'University logo' },
    }))
  }

  const resetLogo = () =>
    setDraft((current) => ({
      ...current,
      logo: { ...current.logo, src: '/assets/mbu-logo.png' },
    }))

  const handleSave = () => {
    const found = validateSite(draft)
    setErrors(found)
    if (hasErrors(found)) return
    saveSite(draft)
    /* Reported so the panel's Done button can be enabled, exactly as the
       experiment editor has always done. */
    onSaved?.()
  }

  const handleRestore = () => {
    setDraft(site)
    setErrors({})
    resetToDefaults()
  }

  return (
    <div className="dev-stack">
      <section className="dev-card" aria-label="University and laboratory text">
        <div className="dev-card__head">
          <h3 className="dev-card__title">University and laboratory text</h3>
          <div className="dev-card__actions">
            <button type="button" className="btn" onClick={handleRestore}>
              Restore defaults
            </button>
            <button type="button" className="btn btn--primary" onClick={handleSave}>
              <Icon name="check" size={16} />
              Save changes
            </button>
          </div>
        </div>

        {dirty && (
          <div className="dev-status dev-status--warn" role="status">
            <Icon name="info" size={16} />
            <span>You have unsaved changes.</span>
          </div>
        )}

        {Object.keys(errors).length > 0 && (
          <div className="dev-status dev-status--error" role="alert">
            <Icon name="alert" size={16} />
            <span>{summarise(errors)}</span>
          </div>
        )}

        <div className="dev-grid">
          <TextField
            label="University name"
            value={draft.universityName}
            onChange={(v) => setField('universityName', v)}
            placeholder="Mohan Babu University"
            error={errors.universityName}
          />
          <TextField
            label="University name (displayed)"
            value={draft.universityNameDisplay}
            onChange={(v) => setField('universityNameDisplay', v)}
            placeholder="MOHAN BABU UNIVERSITY"
            hint="The large heading on the home page."
            error={errors.universityNameDisplay}
          />
          <TextField
            label="Laboratory name"
            value={draft.labName}
            onChange={(v) => setField('labName', v)}
            placeholder="Data Science Laboratory"
            error={errors.labName}
          />
          <TextField
            label="Laboratory name (displayed)"
            value={draft.labNameDisplay}
            onChange={(v) => setField('labNameDisplay', v)}
            placeholder="DATA SCIENCE LABORATORY"
            error={errors.labNameDisplay}
          />
          <TextField
            label="Subject code label"
            value={draft.subjectCodeLabel}
            onChange={(v) => setField('subjectCodeLabel', v)}
            placeholder="SUBJECT CODE"
            error={errors.subjectCodeLabel}
          />
          <TextField
            label="Subject code"
            value={draft.subjectCode}
            onChange={(v) => setField('subjectCode', v)}
            placeholder="23CS2101"
            hint="Shown as “SUBJECT CODE: value” in the header card."
            error={errors.subjectCode}
          />
          <TextField
            label="Location"
            value={draft.location}
            onChange={(v) => setField('location', v)}
            placeholder="Sankararamam, Nellore, Andhra Pradesh, India"
            full
          />
          <TextField
            label="Portal label"
            value={draft.portalLabel}
            onChange={(v) => setField('portalLabel', v)}
            placeholder="Laboratory Portal"
            hint="The badge beside the logo on the home page."
            full
          />
        </div>
      </section>

      {/* ---------------------------------------------------------- logo */}
      <section className="dev-card" aria-label="Logo">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Logo</h3>
          <button type="button" className="btn btn--primary" onClick={handleSave}>
            <Icon name="check" size={16} />
            Save changes
          </button>
        </div>

        <span className="dev-hint">
          The logo keeps its existing position and size on the page. Uploaded images are resized in
          your browser so they fit comfortably inside browser storage.
        </span>

        <div className="dev-preview-row">
          <span className="dev-label">As it appears in the header</span>
          <span className="uni-card__logo" style={{ maxWidth: '200px', width: '200px' }}>
            <img src={draft.logo?.src} alt="" style={{ aspectRatio: `${draft.logo?.width} / ${draft.logo?.height}` }} />
          </span>
        </div>

        <PhotoPicker
          label="Replace logo"
          folder="logo"
          /* Show the current logo when it is a real asset, so the developer can
             see what they are about to replace. */
          value={isRemoteAsset(draft.logo?.src) || draft.logo?.src?.startsWith('data:') ? draft.logo.src : null}
          onChange={setLogo}
          onRemove={resetLogo}
        />

        <div className="dev-field dev-field--full">
          <TextField
            label="Logo alt text"
            value={draft.logo?.alt ?? ''}
            onChange={(v) => setDraft((c) => ({ ...c, logo: { ...c.logo, alt: v } }))}
            placeholder="Mohan Babu University official logo"
            hint="Describes the image for screen readers."
            full
          />
        </div>
      </section>

      <SecuritySection />
    </div>
  )
}

/**
 * States plainly what protects a canonical write, for whoever maintains the site.
 *
 * There is no prompt in the interface - opening an editor asks for nothing, so
 * there is nothing here for a visitor to complete and nothing in the bundle worth
 * stealing. The decision is made in the database: a write is only accepted from a
 * session Row Level Security recognises, and `saveRemoteState` will not even send
 * one otherwise.
 *
 * What is left in this section is the SQL that connects the two ends - the account
 * Supabase knows about, and `is_admin()` recognising it - because that link is easy
 * to get wrong and impossible to guess. The address is read from the current session
 * rather than written into the source, so no account is named in the shipped bundle.
 */
function SecuritySection() {
  const { supabaseReady, isAdmin, session } = useContent()

  /*
   * The account to check, taken from the session that is actually present.
   *
   * A placeholder when there is none, because the SQL is a thing to run in the
   * Supabase editor by hand - not something the page executes - and a guess in a
   * code sample is clearer than a hard-coded address in the shipped bundle.
   */
  const account = session?.user?.email || 'your-administrator@example.com'

  return (
    <section className="dev-card" aria-label="Editing security">
      <div className="dev-card__head">
        <h3 className="dev-card__title">Editing security</h3>
        <span className={`badge ${isAdmin ? 'badge--success' : 'badge--navy'}`}>
          {isAdmin ? 'This browser can save' : 'This browser cannot save'}
        </span>
      </div>

      <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
        Nothing here asks you for anything. Opening an editor is free, and it grants nothing —
        there is no secret in the page to find. A save is accepted only if the <strong>Supabase
        session</strong> it carries is recognised by <strong>Row Level Security</strong>, in the
        database. On a browser that holds no such session the write is not sent at all, and the
        panel says so rather than showing a save that did not happen.
      </p>

      {!supabaseReady && (
        <div className="dev-status dev-status--error" role="alert">
          <Icon name="alert" size={16} />
          <span>
            Supabase is not configured, so edits stay in this browser and are not visible to
            anyone else.
          </span>
        </div>
      )}

      <div
        className="dev-status"
        style={{ color: 'var(--ink-600)', background: 'var(--surface-2)', border: '1px solid var(--line)' }}
      >
        <Icon name="info" size={16} />
        <span>
          A valid session is not enough on its own — Supabase also has to recognise the account
          behind it as an administrator. Run this once to confirm the two are connected.
        </span>
      </div>

      {/* .code__body is styled for the line-numbered grid inside CodeBlock. Used
          bare here, so it needs its own padding or the text sits on the border. */}
      <pre
        className="code__body"
        style={{
          maxHeight: 'none',
          borderRadius: 'var(--r-md)',
          margin: 0,
          padding: 'var(--sp-4)',
        }}
      >
{`-- Expect: t (is_admin recognises the account)
select public.is_admin() is_admin,
       '${account}'::text signed_in_as;

-- Optional: records who last saved, shown nowhere on the site.
alter table public.site_content
  add column if not exists updated_by text;`}
      </pre>
    </section>
  )
}