import { useState, type FormEvent } from 'react'
import { ArrowUp, Sparkles, X } from 'lucide-react'
import { answerSpreadQuestion } from '../services/aiService'
import type { AppSettings, CatalogItem, EditorialArticle, MagazineSpread } from '../types/catalog'

interface AssistantDrawerProps {
  spread: MagazineSpread
  items: CatalogItem[]
  article?: EditorialArticle
  settings: AppSettings
  onClose: () => void
}

export function AssistantDrawer({ spread, items, article, settings, onClose }: AssistantDrawerProps) {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim()) return
    setPending(true)
    setAnswer('')
    setNote('')
    try {
      const result = await answerSpreadQuestion(settings, spread, items, question.trim(), article)
      setAnswer(result.value)
      setNote(result.note ?? (result.source === 'local' ? 'Answered from this spread. Add an AI endpoint in Settings for model-assisted answers.' : 'Based only on this spread.'))
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not answer that question.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button onClick={onClose} aria-label="Close spread Q&A" className="absolute inset-0 bg-ink/25" />
      <aside className="relative flex h-full w-[min(94vw,480px)] flex-col border-l border-line bg-paper">
        <div className="flex items-center justify-between border-b border-line px-5 py-5">
          <div>
            <p className="mb-1 flex items-center gap-2 text-[9px] uppercase tracking-[0.15em] text-muted"><Sparkles size={14} /> Ask this spread</p>
            <h2 className="font-editorial text-2xl">{spread.title}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <p className="text-sm leading-6 text-muted">Ask about products, prices, specs, notes, or this article. Answers use the current spread only.</p>
          {answer && <div className="mt-6 border-l-2 border-ink bg-surface/40 px-4 py-4 text-sm leading-6">{answer}</div>}
          {note && <p className="mt-3 text-[10px] leading-5 text-muted">{note}</p>}
        </div>
        <form onSubmit={submit} className="border-t border-line p-4">
          <label htmlFor="spread-question" className="sr-only">Question about this spread</label>
          <div className="flex items-end gap-2 border border-line bg-paper p-2">
            <textarea id="spread-question" rows={2} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about this spread…" className="min-h-12 flex-1 resize-none bg-transparent p-2 text-sm outline-none" />
            <button disabled={pending || !question.trim()} aria-label="Send question" className="mb-1 rounded-full bg-ink p-2 text-paper disabled:opacity-40">{pending ? <span className="block h-4 w-4 animate-pulse rounded-full bg-paper" /> : <ArrowUp size={17} />}</button>
          </div>
        </form>
      </aside>
    </div>
  )
}
