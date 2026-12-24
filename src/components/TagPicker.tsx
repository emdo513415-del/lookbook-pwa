import { useState } from 'react'
import { X } from 'lucide-react'
import { canonicalizeTags, uniqueTags } from '../services/tagSuggestionService'

interface TagPickerProps {
  idPrefix: string
  tags: string[]
  existingTags: string[]
  suggestedTags?: string[]
  onChange: (tags: string[]) => void
}

export function TagPicker({ idPrefix, tags, existingTags, suggestedTags = [], onChange }: TagPickerProps) {
  const [draft, setDraft] = useState('')
  const selectedTags = uniqueTags(tags)
  const selectedNames = new Set(selectedTags.map((tag) => tag.toLocaleLowerCase()))

  function addTag(value: string) {
    const additions = canonicalizeTags([value], existingTags)
    if (!additions.length) return
    onChange(uniqueTags([...selectedTags, ...additions]))
    setDraft('')
  }

  function removeTag(tagToRemove: string) {
    onChange(selectedTags.filter((tag) => tag.toLocaleLowerCase() !== tagToRemove.toLocaleLowerCase()))
  }

  return (
    <div className="space-y-3">
      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Selected tags">
          {selectedTags.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 border border-line bg-surface px-2 py-1 text-xs">
              {tag}
              <button type="button" onClick={() => removeTag(tag)} aria-label={`Remove ${tag} tag`} className="rounded-full p-0.5 hover:bg-paper">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {suggestedTags.length > 0 && (
        <div>
          <p className="mb-2 text-[9px] uppercase tracking-[0.12em] text-muted">Suggested from product metadata</p>
          <div className="flex flex-wrap gap-2">
            {suggestedTags.map((tag) => {
              const isSelected = selectedNames.has(tag.toLocaleLowerCase())
              return (
                <button
                  type="button"
                  key={tag}
                  aria-pressed={isSelected}
                  onClick={() => isSelected ? removeTag(tag) : addTag(tag)}
                  className={`border border-line px-2 py-1 text-xs hover:bg-surface ${isSelected ? 'bg-surface' : ''}`}
                >
                  {tag}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]">
        <label className="sr-only" htmlFor={`${idPrefix}-existing`}>Choose an existing tag</label>
        <select
          id={`${idPrefix}-existing`}
          value=""
          onChange={(event) => addTag(event.target.value)}
          className="w-full border border-line bg-paper px-3 py-3 text-sm"
        >
          <option value="">Choose existing tag…</option>
          {existingTags.map((tag) => (
            <option key={tag} value={tag} disabled={selectedNames.has(tag.toLocaleLowerCase())}>{tag}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor={`${idPrefix}-new`}>Create or select a tag</label>
        <input
          id={`${idPrefix}-new`}
          list={`${idPrefix}-options`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addTag(draft)
            }
          }}
          placeholder="Create a new tag"
          className="w-full border border-line bg-paper px-3 py-3 text-sm"
        />
        <datalist id={`${idPrefix}-options`}>
          {existingTags.map((tag) => <option key={tag} value={tag} />)}
        </datalist>
        <button type="button" disabled={!draft.trim()} onClick={() => addTag(draft)} className="border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:bg-surface disabled:opacity-50">
          Add tag
        </button>
      </div>
    </div>
  )
}
