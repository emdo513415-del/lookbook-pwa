import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import type { CatalogItem, EditorialArticle, ProductDepartment } from '../types/catalog'

interface DepartmentManagementModalProps {
  departments: ProductDepartment[]
  items: CatalogItem[]
  articles: EditorialArticle[]
  onClose: () => void
  onCreate: (name: ProductDepartment) => Promise<void>
  onRename: (currentName: ProductDepartment, nextName: ProductDepartment) => Promise<void>
  onDelete: (name: ProductDepartment) => Promise<void>
}

export function DepartmentManagementModal({
  departments, items, articles, onClose, onCreate, onRename, onDelete
}: DepartmentManagementModalProps) {
  const [newName, setNewName] = useState('')
  const [editingDepartment, setEditingDepartment] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [busyDepartment, setBusyDepartment] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusyDepartment('__new__')
    try {
      await onCreate(newName)
      setNewName('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The department could not be added.')
    } finally {
      setBusyDepartment(null)
    }
  }

  async function submitRename(event: FormEvent<HTMLFormElement>, currentName: string) {
    event.preventDefault()
    setError('')
    setBusyDepartment(currentName)
    try {
      await onRename(currentName, nameDraft)
      setEditingDepartment(null)
      setNameDraft('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The department could not be renamed.')
    } finally {
      setBusyDepartment(null)
    }
  }

  async function confirmDelete(name: string) {
    const confirmed = window.confirm(`Delete the empty department “${name}”? Departments with products or saved articles must be emptied before deletion.`)
    if (!confirmed) return
    setError('')
    setBusyDepartment(name)
    try {
      await onDelete(name)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The department could not be deleted.')
    } finally {
      setBusyDepartment(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="department-management-title">
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-5">
          <div>
            <p className="mb-2 text-[9px] uppercase tracking-[0.17em] text-muted">Catalog taxonomy</p>
            <h2 id="department-management-title" className="font-editorial text-4xl">Manage departments</h2>
            <p className="mt-2 text-xs leading-5 text-muted">Rename to update assigned products and saved articles. A department can only be deleted when it has no products or articles.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close department manager" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>

        {error && <p role="alert" className="mb-4 border border-line bg-surface px-4 py-3 text-sm">{error}</p>}

        <form onSubmit={(event) => void submitCreate(event)} className="mb-5 flex gap-2">
          <input required value={newName} disabled={Boolean(busyDepartment)} onChange={(event) => setNewName(event.target.value)} aria-label="New department name" placeholder="Add a department" className="min-w-0 flex-1 border border-line bg-paper px-3 py-2 text-sm" />
          <button type="submit" disabled={Boolean(busyDepartment)} className="inline-flex items-center gap-2 bg-ink px-4 py-2 text-[9px] uppercase tracking-[0.12em] text-paper disabled:opacity-50"><Plus size={13} /> Add</button>
        </form>

        <ul className="divide-y divide-line border-y border-line">
          {departments.map((department) => {
            const productCount = items.filter((item) => item.department === department).length
            const articleCount = articles.filter((article) => article.department === department).length
            const isEditing = editingDepartment === department
            const isBusy = busyDepartment === department
            return (
              <li key={department} className="py-4">
                {isEditing ? (
                  <form onSubmit={(event) => void submitRename(event, department)} className="flex flex-wrap gap-2">
                    <input autoFocus required value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} aria-label={`New name for ${department}`} className="min-w-0 flex-1 border border-line bg-paper px-3 py-2 text-sm" />
                    <button type="submit" disabled={isBusy} className="bg-ink px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-paper disabled:opacity-50">{isBusy ? 'Saving…' : 'Save name'}</button>
                    <button type="button" onClick={() => { setEditingDepartment(null); setNameDraft('') }} className="border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em]">Cancel</button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-editorial text-2xl">{department}</h3>
                      <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted">{productCount} {productCount === 1 ? 'product' : 'products'} · {articleCount} {articleCount === 1 ? 'article' : 'articles'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" disabled={Boolean(busyDepartment)} onClick={() => { setEditingDepartment(department); setNameDraft(department); setError('') }} className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:bg-surface disabled:opacity-50"><Pencil size={13} /> Rename</button>
                      <button type="button" disabled={Boolean(busyDepartment) || departments.length <= 1 || productCount > 0 || articleCount > 0} onClick={() => void confirmDelete(department)} title={departments.length <= 1 ? 'At least one department must remain' : productCount || articleCount ? 'Move or delete its products and articles before deleting this department' : 'Delete empty department'} className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-muted hover:bg-surface disabled:opacity-50"><Trash2 size={13} /> Delete</button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
