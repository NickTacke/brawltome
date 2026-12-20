'use client'
import type { DiscoveryClanHitContract, DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { legendAvatarUrl } from '@brawltome/game-data'
import { Shield } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDebounce } from 'use-debounce'
import { navItems } from '@/components/sidebar/nav-items'
import { Avatar, AvatarFallback, AvatarImage, Card } from '@/components/ui'
import { track } from '@/lib/analytics/browser'
import { trpc } from '@/lib/trpc'
import { CommandFooter } from './CommandFooter'
import { CommandRow } from './CommandRow'
import { SearchInput } from './SearchInput'
import type { Command } from './utils'
import { buildCommands, isNumericPlayerId } from './utils'

export function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [debouncedQuery] = useDebounce(query, 200)
  const [playerResults, setPlayerResults] = useState<DiscoveryPlayerHitContract[]>([])
  const [clanResults, setClanResults] = useState<DiscoveryClanHitContract[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const lastCommandsRef = useRef<Command[] | null>(null)

  const isSearchMode = query.trim().length >= 2

  const commands = useMemo<Command[]>(
    () => buildCommands({ isSearchMode, navItems, playerResults, clanResults }),
    [isSearchMode, playerResults, clanResults],
  )

  const close = useCallback(() => {
    setOpen(false)
  }, [])

  const activate = useCallback(
    (cmd: Command) => {
      if (cmd.kind === 'player' || cmd.kind === 'clan') {
        track({
          name: 'search.selected',
          source: 'palette',
          position: Math.min(commands.indexOf(cmd), 100),
          viaAlias: cmd.kind === 'player' && Boolean(cmd.matchedAlias),
        })
      }

      router.push(cmd.href)
      close()
    },
    [router, close, commands],
  )

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!open) {
          track({ name: 'feature.used', feature: 'command_palette.open' })
        }

        setOpen((o) => !o)
      } else if (e.key === 'Escape' && open) {
        e.preventDefault()
        close()
      }
    }

    window.addEventListener('keydown', handler)

    return () => window.removeEventListener('keydown', handler)
  }, [open, close])

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus())

      return
    }

    const t = setTimeout(() => {
      setQuery('')
      setPlayerResults([])
      setClanResults([])
      setSelectedIndex(0)
    }, 200)

    return () => clearTimeout(t)
  }, [open])

  if (lastCommandsRef.current !== commands) {
    lastCommandsRef.current = commands
    if (selectedIndex !== 0) {
      setSelectedIndex(0)
    }
  }

  useEffect(() => {
    if (!open) {
      return
    }

    let cancelled = false

    if (debouncedQuery.trim().length < 2) {
      setPlayerResults([])
      setClanResults([])
      setIsSearching(false)

      return
    }

    setIsSearching(true)
    const started = performance.now()

    trpc.search.local
      .query({ query: debouncedQuery })
      .then((data) => {
        if (cancelled) {
          return
        }

        track({
          name: 'search.performed',
          source: 'palette',
          query: debouncedQuery,
          results: Math.min(data.players.length + data.clans.length, 100),
          aliasResults: Math.min(data.players.filter((p) => p.matchedAlias).length, 100),
          latencyMs: Math.min(Math.round(performance.now() - started), 600000),
        })

        setPlayerResults(data.players)
        setClanResults(data.clans)
        setIsSearching(false)
      })
      .catch(() => {
        if (cancelled) {
          return
        }

        track({
          name: 'search.failed',
          source: 'palette',
          latencyMs: Math.min(Math.round(performance.now() - started), 600000),
        })

        setIsSearching(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, debouncedQuery])

  useEffect(() => {
    if (!open) {
      return
    }

    const list = listRef.current

    if (!list) {
      return
    }

    const el = list.querySelector<HTMLElement>(`[data-index="${selectedIndex}"]`)

    if (el) {
      el.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedIndex, open])

  useEffect(() => {
    if (!open) {
      return
    }

    const prev = document.body.style.overflow

    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => Math.min(i + 1, Math.max(0, commands.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const cmd = commands[selectedIndex]

      if (cmd) {
        activate(cmd)

        return
      }

      if (isNumericPlayerId(query)) {
        router.push(`/player/${query.trim()}`)
        close()
      }
    }
  }

  return (
    <div
      className={`fixed inset-0 z-[60] flex items-start justify-center pt-[15vh] transition-opacity duration-200 ${
        open ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
      inert={!open}
    >
      <div
        className="absolute inset-0 bg-black/60"
        onClick={close}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        role="button"
        tabIndex={-1}
        aria-label="Close command palette"
      />

      <Card
        className={`relative w-full max-w-xl mx-4 bg-card border-border shadow-2xl overflow-hidden transition-[opacity,transform] duration-200 ease-out ${
          open ? 'translate-y-0 scale-100 opacity-100' : '-translate-y-3 scale-[0.98] opacity-0'
        }`}
        // biome-ignore lint/a11y/useSemanticElements: native <dialog> incompatible with the always-mounted opacity transition; migration needs @starting-style/allow-discrete CSS.
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <SearchInput
          value={query}
          onChange={setQuery}
          onKeyDown={handleInputKeyDown}
          isSearching={isSearching}
          inputRef={inputRef}
        />

        <div
          ref={listRef}
          className="max-h-[50vh] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 [&::-webkit-scrollbar-track]:bg-transparent"
        >
          {query.trim().length < 2 ? (
            <>
              <div className="text-[10px] font-bold uppercase text-muted-foreground px-4 pt-3 pb-1 tracking-wider">
                Navigation
              </div>
              {commands.map((cmd, index) => (
                <CommandRow
                  key={cmd.id}
                  index={index}
                  selected={index === selectedIndex}
                  onSelect={() => activate(cmd)}
                  onHover={() => setSelectedIndex(index)}
                  isLast={index === commands.length - 1}
                >
                  {cmd.kind === 'nav' && (
                    <>
                      <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground shrink-0">
                        {cmd.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-card-foreground">{cmd.label}</div>
                        <div className="text-xs text-muted-foreground">Go to {cmd.href}</div>
                      </div>
                    </>
                  )}
                </CommandRow>
              ))}
            </>
          ) : commands.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              {isSearching || debouncedQuery.trim().length < 2 ? 'Searching...' : 'No results found.'}
            </div>
          ) : (
            commands.map((cmd, index) => (
              <CommandRow
                key={cmd.id}
                index={index}
                selected={index === selectedIndex}
                onSelect={() => activate(cmd)}
                onHover={() => setSelectedIndex(index)}
                isLast={index === commands.length - 1}
              >
                {cmd.kind === 'player' && (
                  <>
                    <Avatar className="h-10 w-10 border border-border bg-muted rounded-md shrink-0">
                      {cmd.bestLegendNameKey && (
                        <AvatarImage
                          src={legendAvatarUrl(cmd.bestLegendNameKey)}
                          alt={cmd.bestLegendNameKey}
                          className="object-cover object-top"
                        />
                      )}
                      <AvatarFallback className="text-[10px] uppercase font-bold text-muted-foreground rounded-md">
                        {cmd.label.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-card-foreground truncate">{cmd.label}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {cmd.matchedAlias ? `Matched alias: ${cmd.matchedAlias}` : (cmd.region ?? 'Unknown')}
                      </div>
                    </div>
                    <div className="text-sm font-mono text-primary shrink-0">{cmd.rating ?? 'Unavailable'}</div>
                  </>
                )}
                {cmd.kind === 'clan' && (
                  <>
                    <div className="h-10 w-10 rounded-full border border-border bg-muted flex items-center justify-center shrink-0">
                      <Shield className="h-5 w-5 text-muted-foreground fill-current" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-card-foreground truncate">{cmd.label}</div>
                      <div className="text-xs text-muted-foreground">Clan</div>
                    </div>
                  </>
                )}
              </CommandRow>
            ))
          )}
        </div>

        <CommandFooter />
      </Card>
    </div>
  )
}
