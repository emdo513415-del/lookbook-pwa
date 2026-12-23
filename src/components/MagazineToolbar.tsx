import { ChevronLeft, ChevronRight, CircleSlash, LoaderCircle, Menu, Plus, Settings2, Sparkles, Wifi, WifiOff } from 'lucide-react'

interface MagazineToolbarProps {
  issueMarker: string
  canGoBack: boolean
  canGoForward: boolean
  gestureMode: boolean
  online: boolean
  syncing: boolean
  onPrevious: () => void
  onNext: () => void
  onContents: () => void
  onAddLink: () => void
  onAssistant: () => void
  onToggleGesture: () => void
  onSettings: () => void
  onSync: () => void
}

export function MagazineToolbar({
  issueMarker, canGoBack, canGoForward, gestureMode, online, onPrevious, onNext, onContents,
  onAddLink, onAssistant, onToggleGesture, onSettings, onSync, syncing
}: MagazineToolbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-7 lg:px-12">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onContents} aria-label="Open table of contents" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-surface"><Menu size={19} /></button>
          <div className="hidden font-editorial text-[25px] font-semibold tracking-[0.16em] sm:block">FORME</div>
          <div className="min-w-0 border-l border-line pl-3 sm:ml-2">
            <p className="truncate text-[9px] uppercase tracking-[0.12em] text-muted sm:text-[10px]">{issueMarker}</p>
            <div className="mt-1 flex items-center gap-1">
              <button onClick={onPrevious} disabled={!canGoBack} aria-label="Previous spread" className="rounded-full p-1 transition hover:bg-surface disabled:opacity-40"><ChevronLeft size={16} /></button>
              <button onClick={onNext} disabled={!canGoForward} aria-label="Next spread" className="rounded-full p-1 transition hover:bg-surface disabled:opacity-40"><ChevronRight size={16} /></button>
              <span className="ml-1 text-[8px] uppercase tracking-[0.12em] text-muted sm:hidden">Spread</span>
            </div>
          </div>
        </div>
        <nav className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button onClick={onAddLink} aria-label="Add a product or article link" title="Add link" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface sm:w-11"><Plus size={19} /></button>
          <button onClick={onAssistant} aria-label="Ask about this spread" title="Ask this spread" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface sm:w-11"><Sparkles size={18} /></button>
          <button onClick={onToggleGesture} aria-label={gestureMode ? 'Turn markup mode off' : 'Turn markup mode on'} aria-pressed={gestureMode} title={gestureMode ? 'Markup mode on' : 'Markup mode'} className={`flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface sm:w-11 ${gestureMode ? 'bg-surface' : ''}`}>
            <CircleSlash size={18} />
          </button>
          <button onClick={onSync} disabled={syncing} aria-label={syncing ? 'Syncing with Notion' : online ? 'Sync with Notion' : 'Notion sync unavailable offline'} title={syncing ? 'Syncing' : online ? 'Sync with Notion' : 'Offline'} className="hidden h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface disabled:opacity-50 sm:flex">
            {syncing ? <LoaderCircle size={17} className="animate-spin" /> : online ? <Wifi size={17} /> : <WifiOff size={17} />}
          </button>
          <button onClick={onSettings} aria-label="Settings" title="Settings" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface sm:w-11"><Settings2 size={18} /></button>
        </nav>
      </div>
      {gestureMode && <div className="border-t border-line bg-surface px-4 py-2 text-center text-[9px] uppercase tracking-[0.13em] sm:text-[10px]">Markup mode · circle an item to like · draw a line across it to pass</div>}
    </header>
  )
}
