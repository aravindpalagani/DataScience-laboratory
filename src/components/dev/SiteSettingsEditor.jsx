import { useEffect, useState } from 'react'

import { useContent } from '../../store/ContentContext.jsx'
import { hasErrors, summarise, validateSite } from '../../lib/validation.js'
import { isRemoteAsset } from '../../lib/assets.js'
import { ADMIN_EMAIL } from '../../lib/adminAuth.js'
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
export default function SiteSettingsEditor() {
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
  }

  const handleRestore = () => {
    setDraft(site)
    setErrors({})
    resetToDefaults()
  }

  return (
    <div className="dev-stack">
      <section className="dev-card">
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
      <section className="dev-card">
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
 * Explains where the Developer Mode PIN now lives.
 *
 * The PIN used to be a hash in this browser, which was readable and bypassable.
 * It is now held by Supabase and checked by public.verify_dev_pin(), so it is
 * never shipped to visitors. Changing it means one SQL statement, shown here so
 * nobody has to guess.
 */
function SecuritySection() {
  const { supabaseReady, isAdmin } = useContent()

  return (
    <section className="dev-card">
      <div className="dev-card__head">
        <h3 className="dev-card__title">Developer Mode security</h3>
        <span className={`badge ${isAdmin ? 'badge--success' : 'badge--navy'}`}>
          {isAdmin ? 'Administrator signed in' : 'Not signed in'}
        </span>
      </div>

      <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
        Developer Mode is guarded by two separate checks. The <strong>PIN</strong> unlocks the
        editor and is verified by Postgres through <code className="mono">verify_dev_pin()</code>,
        so it is never present in the page source. The{' '}
        <strong>administrator session</strong> is what Supabase checks before accepting a write.
      </p>

      {!supabaseReady && (
        <div className="dev-status dev-status--error" role="alert">
          <Icon name="alert" size={16} />
          <span>Supabase is not configured, so the PIN cannot be verified.</span>
        </div>
      )}

      <div className="dev-status" style={{ color: 'var(--ink-600)', background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
        <Icon name="info" size={16} />
        <span>
          To change the PIN, run this in the Supabase SQL Editor — the browser cannot change it by
          design.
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
{`insert into public.admin_pin (id, pin_hash)
values (1, crypt('NEW_PIN_HERE', gen_salt('bf', 10)))
on conflict (id) do update
  set pin_hash = excluded.pin_hash, updated_at = now();`}
      </pre>

      <div
        className="dev-status"
        style={{ color: 'var(--ink-600)', background: 'var(--surface-2)', border: '1px solid var(--line)' }}
      >
        <Icon name="info" size={16} />
        <span>
          Signing in is not enough on its own — Supabase also has to recognise this account as
          an administrator. Run this once to confirm the two are connected.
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
       '${ADMIN_EMAIL}'::text signed_in_as;

-- Optional: records who last saved, shown nowhere on the site.
alter table public.site_content
  add column if not exists updated_by text;`}
      </pre>
    </section>
  )
}