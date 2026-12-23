import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import type { AppSettings } from '../types/catalog'

interface SettingsModalProps {
  settings: AppSettings
  onboarding?: boolean
  onSave: (settings: AppSettings) => Promise<void>
  onClose: () => void
  onResetHistory: () => Promise<void>
}

export function SettingsModal({ settings, onboarding = false, onSave, onClose, onResetHistory }: SettingsModalProps) {
  const [form, setForm] = useState(settings)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  function setField<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({ ...form, onboardingComplete: true })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function skipForNow() {
    setSaving(true)
    setError('')
    try {
      await onSave({ ...form, onboardingComplete: true })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function reset() {
    if (!window.confirm('Reset recommendations, all item ratings, and brand visit history? This cannot be undone.')) return
    setError('')
    try {
      await onResetHistory()
      setNotice('Recommendation history, item ratings, and brand visit history were reset.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reset catalog history.')
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <section className="max-h-[94vh] w-full max-w-2xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="flex items-start justify-between gap-5">
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.17em] text-muted">{onboarding ? 'A few details, if you like' : 'Your local catalog'}</p>
            <h2 id="settings-title" className="font-editorial text-4xl">{onboarding ? 'Make it yours.' : 'Settings'}</h2>
          </div>
          {!onboarding && <button onClick={onClose} aria-label="Close settings" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>}
        </div>
        <p className="mt-3 max-w-xl text-xs leading-5 text-muted">
          Your catalog lives on this device. The Notion integration key is stored in this browser’s IndexedDB. For shared or public deployments, use a trusted server proxy and never put a shared integration secret in client code.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-5">
          <fieldset className="space-y-4 border-t border-line pt-5">
            <legend className="pr-3 text-[9px] font-semibold uppercase tracking-[0.16em]">Notion database sync</legend>
            <div>
              <label htmlFor="notion-token" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Integration key</label>
              <input id="notion-token" type="password" autoComplete="new-password" value={form.notionApiKey} onChange={(event) => setField('notionApiKey', event.target.value)} placeholder="secret_…" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="notion-database" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Database ID</label>
              <input id="notion-database" value={form.notionDatabaseId} onChange={(event) => setField('notionDatabaseId', event.target.value)} placeholder="32-character database ID" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="notion-parent-page" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Parent page ID · for automatic setup</label>
              <input id="notion-parent-page" value={form.notionParentPageId} onChange={(event) => setField('notionParentPageId', event.target.value)} placeholder="Notion page ID or URL" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <p className="text-[10px] leading-5 text-muted">If the database ID is blank, the first sync looks for a “FORME Lookbook” database under this parent page and creates it with the required schema if needed. Share the parent page with your integration first. Automatic sync runs when the app opens, reconnects online, or returns to the foreground after a minute.</p>
            <p className="text-[10px] leading-5 text-muted">A manually connected database needs these exact properties: Name, Brand, Department, Image URL, Price, Tags, Status, Added Date, Notes/Specs, and URL.</p>
            <p className="text-[10px] leading-5 text-muted">If direct browser requests are blocked by CORS, set <code className="bg-surface px-1">VITE_NOTION_PROXY_URL</code> to a trusted HTTPS proxy endpoint. The app forwards the integration key only over the request Authorization header.</p>
          </fieldset>

          <fieldset className="space-y-4 border-t border-line pt-5">
            <legend className="pr-3 text-[9px] font-semibold uppercase tracking-[0.16em]">Optional AI endpoint</legend>
            <div>
              <label htmlFor="ai-endpoint" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">OpenAI-compatible chat completions URL</label>
              <input id="ai-endpoint" type="url" value={form.aiEndpoint} onChange={(event) => setField('aiEndpoint', event.target.value)} placeholder="http://localhost:11434/v1/chat/completions" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ai-model" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Model name</label>
                <input id="ai-model" value={form.aiModel} onChange={(event) => setField('aiModel', event.target.value)} placeholder="Model identifier" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              </div>
              <div>
                <label htmlFor="ai-key" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Optional API key</label>
                <input id="ai-key" type="password" autoComplete="new-password" value={form.aiApiKey} onChange={(event) => setField('aiApiKey', event.target.value)} placeholder="Stored only in this browser" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              </div>
            </div>
            <p className="text-[10px] leading-5 text-muted">An empty endpoint uses deterministic, local-only answers. For remote models, configure an endpoint that allows this app’s origin.</p>
          </fieldset>

          {error && <p role="alert" className="text-sm">{error}</p>}
          {notice && <p role="status" className="text-xs text-muted">{notice}</p>}
          <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-between">
            {!onboarding ? (
              <button type="button" onClick={() => void reset()} className="text-left text-[9px] uppercase tracking-[0.13em] underline underline-offset-4">Reset recommendation and visit history</button>
            ) : <span />}
            <div className="flex justify-end gap-3">
              {onboarding && <button type="button" disabled={saving} onClick={() => void skipForNow()} className="px-4 py-3 text-[9px] uppercase tracking-[0.13em] text-muted">Skip for now</button>}
              <button disabled={saving} className="bg-ink px-5 py-3 text-[9px] uppercase tracking-[0.16em] text-paper disabled:opacity-50">{saving ? 'Saving…' : onboarding ? 'Save & continue' : 'Save settings'}</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}
