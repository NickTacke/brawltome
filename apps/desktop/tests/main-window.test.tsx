import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { AccountRow } from '../ui/window/AccountRow'
import type { Account, NotSignedIn } from '../ui/window/account'
import { createClickGuard } from '../ui/window/account'
import type { AppStatus, OverlayPosition, Settings } from '../ui/window/app-status'
import type { MainWindowProps } from '../ui/window/MainWindow'
import { MainWindow } from '../ui/window/MainWindow'
import { menuAction, spotGroups, spotLabel } from '../ui/window/overlay-spots'
import { PositionPicker } from '../ui/window/PositionPicker'
import { RecentMatches } from '../ui/window/RecentMatches'
import { ToggleRow } from '../ui/window/SettingsSection'
import { SignInPanel } from '../ui/window/SignInPanel'
import { percentText } from '../ui/window/usage-format'
import { elementWithClass, partOf, textOf } from './markup'

// twelve minutes after the newest match in the ready fixture
const NOW_MS = 2_520_000

const signedIn: Account = { state: 'signedIn', name: 'Ada', canUpload: true }

const settings: Settings = {
  overlayPosition: 'middleRight',
  startsWithWindows: true,
  uploadsMatches: true,
  uploadsCustomRooms: false,
}

function fixture(name: string): AppStatus {
  const file = path.join(import.meta.dir, 'fixtures', `app-status-${name}.json`)

  return JSON.parse(readFileSync(file, 'utf8'))
}

function render(status: AppStatus, overrides: Partial<MainWindowProps> = {}): string {
  const ignore = () => {}

  return renderToStaticMarkup(
    <MainWindow
      status={status}
      settings={settings}
      account={signedIn}
      onSignIn={ignore}
      onCancelSignIn={ignore}
      onSignOut={ignore}
      nowMs={NOW_MS}
      onOpenProfile={ignore}
      onResume={ignore}
      onOverlayPositionChange={ignore}
      onStartsWithWindowsChange={ignore}
      onUploadsMatchesChange={ignore}
      onUploadsCustomRoomsChange={ignore}
      onMinimize={ignore}
      onClose={ignore}
      {...overrides}
    />,
  )
}

function withoutResults(status: AppStatus): AppStatus {
  const recentMatches = status.recentMatches.map((recentMatch) => ({ ...recentMatch, isWin: null, ratingChange: null }))

  return { ...status, recentMatches }
}

describe('main window header', () => {
  test("shows the player's own standing and the day's results", () => {
    const header = partOf(render(fixture('ready')), 'standing')

    expect(textOf(header)).toBe('moonfallDiamond·1v12130EloToday·1W 0L·+18')
    expect(header).toContain('src="/banners/Diamond.png"')
  })

  test('leaves the day out while no ranked 1v1 has a result', () => {
    const ready = fixture('ready')
    const you = ready.you === null ? null : { ...ready.you, recentResults: [] }
    const header = partOf(render({ ...ready, you }), 'standing')

    expect(textOf(header)).not.toContain('Today')
  })

  test("counts the session's 1v1 results, not the recent matches", () => {
    const ready = fixture('ready')
    const twoVsTwoWin = { ...ready.recentMatches[1], isWin: true, ratingChange: 14 }
    const header = partOf(render({ ...ready, recentMatches: [ready.recentMatches[0], twoVsTwoWin] }), 'standing')

    expect(textOf(header)).toContain('Today·1W 0L·+18')
  })

  test('a Valhallan player reads Valhallan in their own window', () => {
    const ready = fixture('ready')
    const you = ready.you === null ? null : { ...ready.you, isValhallan: true }
    const header = partOf(render({ ...ready, you }), 'standing')

    expect(textOf(header)).toContain('Valhallan·1v1')
    expect(header).toContain('src="/banners/Valhallan.png"')
  })

  test('a player in placement has no tier yet', () => {
    const ready = fixture('ready')

    const you = { name: 'moonfall', legend: null, rating: 1186, games: 3, isValhallan: false, recentResults: [] }
    const header = partOf(render({ ...ready, you }), 'standing')

    expect(textOf(header)).toContain('Placement 3/10·1v1')
    expect(header).toContain('class="banner-empty"')
  })

  test('waits for the game before it knows the player', () => {
    const header = partOf(render(fixture('idle')), 'standing')

    expect(textOf(header)).toBe('Waiting for BrawlhallaStart the game— / —')
    expect(header).toContain('class="banner-empty"')
  })

  test('asks for a ranked 1v1 once the game is running and read', () => {
    const header = partOf(render({ ...fixture('ready'), you: null }), 'standing')

    expect(textOf(header)).toBe('Queue a ranked 1v1Your Elo shows when it loads— / —')
  })

  test('does not ask to start a game that is already running', () => {
    const header = partOf(render(fixture('unsupported')), 'standing')

    expect(textOf(header)).toBe('Waiting for Brawlhalla— / —')
  })
})

describe('main window', () => {
  test('lists recent matches without a result or Elo change when there is none', () => {
    const matches = partOf(render(withoutResults(fixture('ready'))), 'matches')

    expect(textOf(matches)).toBe('Shinigami12mKoa + rimelight2v232m')
    expect(matches).not.toContain('class="tag')
    expect(matches).not.toContain('class="change')
  })

  test('draws the result and the Elo change once they exist', () => {
    const matches = partOf(render(fixture('ready')), 'matches')

    expect(textOf(matches)).toStartWith('WShinigami+1812m')
    expect(matches).toContain('class="tag won"')
    expect(matches).toContain('class="change up"')
  })

  test('a 2v2 match names both opponents', () => {
    const matches = partOf(render(fixture('ready')), 'matches')

    expect(matches).toContain('Koa + rimelight<small>2v2</small>')
  })

  test('a row click opens the first opponent profile', () => {
    const opened: number[] = []

    const rows = RecentMatches({
      matches: fixture('ready').recentMatches,
      nowMs: NOW_MS,
      onOpenProfile: (brawlhallaId) => opened.push(brawlhallaId),
    })

    elementWithClass(rows, 'match')?.onClick?.()

    expect(opened).toEqual([91913839])
  })

  test('says No matches yet for an empty list', () => {
    const matches = partOf(render(fixture('idle')), 'matches')

    expect(textOf(matches)).toBe('No matches yet')
    expect(matches.match(/class="ghost-row"/g)?.length).toBe(4)
  })

  test('names the stored overlay spot on a closed menu', () => {
    const settingsPart = partOf(
      render(fixture('ready'), { settings: { ...settings, overlayPosition: 'topLeft' } }),
      'settings',
    )

    const button = partOf(settingsPart, 'spot-button')

    expect(textOf(settingsPart)).toEndWith('Start with WindowsOverlay spotTop left')
    expect(button).toContain('aria-haspopup="listbox"')
    expect(button).toContain('aria-expanded="false"')
    expect(settingsPart).not.toContain('role="listbox"')
  })

  // each switch by its label, and whether it is on
  function switches(html: string): Record<string, string> {
    const found = html.matchAll(/role="switch"[^>]*aria-label="([^"]*)" aria-checked="([^"]*)"( disabled)?/g)

    return Object.fromEntries([...found].map(([, label, isOn, disabled]) => [label, `${isOn}${disabled ?? ''}`]))
  }

  test('draws each switch in its stored state', () => {
    expect(switches(render(fixture('ready')))).toEqual({
      'Upload my matches': 'true',
      'Custom rooms too': 'false',
      'Start with Windows': 'true',
    })
  })

  test('custom rooms wait for uploading to be on', () => {
    const html = render(fixture('ready'), {
      settings: { ...settings, uploadsMatches: false, uploadsCustomRooms: true },
    })

    expect(switches(html)).toMatchObject({ 'Upload my matches': 'false', 'Custom rooms too': 'false disabled' })
  })

  test('a switch asks for the opposite of its stored state', () => {
    const asked: boolean[] = []

    const row = ToggleRow({ label: 'Start with Windows', isOn: true, onChange: (isOn) => asked.push(isOn) })

    elementWithClass(row, 'toggle')?.onClick?.()

    expect(asked).toEqual([false])
  })

  test('a paused overlay can be resumed from its line', () => {
    const status = partOf(render({ ...fixture('ready'), isOverlayPaused: true }), 'status-lines')

    expect(textOf(status)).toContain('Overlay pausedResume')
  })
})

describe('account', () => {
  // the rust tests compare against the same file
  const accounts: Account[] = JSON.parse(
    readFileSync(path.join(import.meta.dir, 'fixtures', 'account-states.json'), 'utf8'),
  )

  const notSignedIn = accounts.filter((account): account is NotSignedIn => account.state !== 'signedIn')

  test('has words for every state before someone is signed in', () => {
    const panels = notSignedIn.map((account) => textOf(partOf(render(fixture('ready'), { account }), 'sign-in')))

    expect(panels).toEqual([
      'Signing in',
      'Sign in to use the overlaySign in',
      'Sign in to use the overlayCancelled in the browserSign in',
      'Sign in to use the overlayThe code ran outSign in',
      'Sign in to use the overlayNo connection to BrawlTomeSign in',
      'Sign in to use the overlayCouldn&#x27;t sign in, try again in a minuteSign in',
      'Sign in to use the overlayUpdate first, with Brawlhalla closedSign in',
      'Sign in to use the overlayYou were signed outSign in',
      'Opening your browserCancel',
      'Approve in your browserABCD-2345Open againCancel',
    ])
  })

  test('nothing of the overlay shows until someone is signed in, except that matches go up', () => {
    for (const account of notSignedIn) {
      const html = render(fixture('ready'), { account })

      expect(html).not.toContain('Shinigami')
      expect(html).not.toContain('Overlay spot')
      expect(textOf(partOf(html, 'settings'))).toBe('Upload my matches')
    }
  })

  test('names who is signed in above the settings', () => {
    expect(textOf(partOf(render(fixture('ready')), 'account-row'))).toBe('AdaSigned inSign out')
  })

  test('the second click of a double click does not press the next button', () => {
    const clicks: string[] = []
    let nowMs = 0

    const guard = createClickGuard(() => nowMs)

    guard.noteState('signedOut')
    nowMs = 1_000
    guard.allow(() => clicks.push('sign in'))
    guard.noteState('starting')
    nowMs = 1_200
    guard.allow(() => clicks.push('cancel too soon'))
    guard.noteState('starting')
    nowMs = 1_500
    guard.allow(() => clicks.push('cancel'))

    expect(clicks).toEqual(['sign in', 'cancel'])
  })

  test('each step asks for its own action', () => {
    const asked: string[] = []

    const actions = { onSignIn: () => asked.push('sign in'), onCancelSignIn: () => asked.push('cancel') }

    const pressFirst = (element: Parameters<typeof elementWithClass>[0]) =>
      elementWithClass(element, 'text-button')?.onClick?.()

    pressFirst(SignInPanel({ account: { state: 'signedOut', problem: null }, ...actions }))
    pressFirst(SignInPanel({ account: { state: 'starting' }, ...actions }))
    pressFirst(SignInPanel({ account: { state: 'waitingForApproval', userCode: 'ABCD-2345' }, ...actions }))
    pressFirst(AccountRow({ name: 'Ada', onSignOut: () => asked.push('sign out') }))

    expect(asked).toEqual(['sign in', 'cancel', 'sign in', 'sign out'])
  })
})

describe('last match usage', () => {
  const usage = { cpuMs: 290, cpuPercent: 0.018125, ramMb: 92, requestCount: 1, durationMs: 200_000 }

  function usageText(overrides: Partial<typeof usage>): string {
    const status = { ...fixture('ready'), lastMatchUsage: { ...usage, ...overrides } }

    return textOf(partOf(render(status), 'usage'))
  }

  test('says what the app used in the last match', () => {
    expect(textOf(partOf(render(fixture('ready')), 'usage'))).toBe('Last match·0.02% CPU·92 MB·1 request')
  })

  test('keeps a share too small for two decimals honest', () => {
    expect(percentText(0)).toBe('<0.01%')
    expect(percentText(0.004)).toBe('<0.01%')
    expect(percentText(0.018125)).toBe('0.02%')
    expect(usageText({ cpuPercent: 1.5 })).toContain('1.50% CPU')
  })

  test('counts the requests in words', () => {
    expect(usageText({ requestCount: 0 })).toEndWith('0 requests')
    expect(usageText({ requestCount: 3 })).toEndWith('3 requests')
  })

  test('draws nothing before a match is measured', () => {
    expect(render(fixture('idle'))).not.toContain('class="usage"')
  })
})

describe('overlay spot menu', () => {
  function openMenu(position: OverlayPosition): string {
    return renderToStaticMarkup(<PositionPicker position={position} onChange={() => {}} isInitiallyOpen />)
  }

  test('lists the nine spots in three groups, row by row', () => {
    const groups = spotGroups.map((group) => group.map((spot) => spot.label))

    expect(groups).toEqual([
      ['Top left', 'Top centre', 'Top right'],
      ['Middle left', 'Centre', 'Middle right'],
      ['Bottom left', 'Bottom centre', 'Bottom right'],
    ])

    expect(spotLabel('bottomCenter')).toBe('Bottom centre')
  })

  test('an open menu marks the stored spot and starts on it', () => {
    const html = openMenu('middleRight')
    const list = partOf(html, 'spot-menu')
    const selected = list.match(/<[^>]*aria-selected="true"[^>]*>[^<]*/g) ?? []

    const active = list.match(/<[^>]*data-active="true"[^>]*>[^<]*/g) ?? []
    const rowStarts = list.match(/<[^>]*data-starts-row="true"[^>]*>[^<]*/g) ?? []

    expect(partOf(html, 'spot-button')).toContain('aria-expanded="true"')
    expect(list.match(/role="option"/g)?.length).toBe(9)
    expect(selected.map(textOf)).toEqual(['Middle right'])
    expect(active.map(textOf)).toEqual(['Middle right'])
    expect(rowStarts.map(textOf)).toEqual(['Middle left', 'Bottom left'])
  })

  test('arrow keys move through the spots and stop at the ends', () => {
    expect(menuAction('ArrowDown', 4)).toEqual({ kind: 'move', activeIndex: 5 })
    expect(menuAction('ArrowUp', 4)).toEqual({ kind: 'move', activeIndex: 3 })
    expect(menuAction('ArrowDown', 8)).toEqual({ kind: 'move', activeIndex: 8 })
    expect(menuAction('ArrowUp', 0)).toEqual({ kind: 'move', activeIndex: 0 })
    expect(menuAction('Home', 6)).toEqual({ kind: 'move', activeIndex: 0 })
    expect(menuAction('End', 2)).toEqual({ kind: 'move', activeIndex: 8 })
  })

  test('Enter or Space chooses, Escape or Tab closes, other keys do nothing', () => {
    expect(menuAction('Enter', 1)).toEqual({ kind: 'choose', position: 'topCenter' })
    expect(menuAction(' ', 8)).toEqual({ kind: 'choose', position: 'bottomRight' })
    expect(menuAction('Escape', 3)).toEqual({ kind: 'close' })
    expect(menuAction('Tab', 3)).toEqual({ kind: 'close' })
    expect(menuAction('a', 3)).toEqual({ kind: 'none' })
  })
})
