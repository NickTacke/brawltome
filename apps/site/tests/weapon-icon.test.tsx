import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { MoveChips } from '../src/components/match/page/moments/MoveChips'
import { WeaponMark } from '../src/components/match/review/WeaponMark'
import { WeaponIcon } from '../src/components/match/WeaponIcon'
import { heldWeaponPictureUrls, weaponIconUrl } from '../src/components/match/weapon-icon'

const gadgets = ['BouncyBomb', 'BubbleBomb', 'HomingBoomerang', 'ProxMine', 'SpawnBotFlyby', 'SpikeBall', 'StickyBomb']

const isThere = (url: string | null) => url !== null && existsSync(join(import.meta.dir, '../public', url))

describe('weapon icons', () => {
  test('every weapon has its icon, and one on a plate for the replay', () => {
    for (const [weapon, url] of Object.entries(heldWeaponPictureUrls)) {
      expect({ weapon, icon: isThere(weaponIconUrl(weapon)) }).toEqual({ weapon, icon: true })
      expect({ weapon, badge: isThere(url) }).toEqual({ weapon, badge: true })
    }

    expect(isThere(weaponIconUrl('Unarmed'))).toBe(true)
  })

  test('a gadget has its own icon', () => {
    for (const gadget of gadgets) {
      expect(weaponIconUrl(gadget)).toBe(`/images/weapons/gadgets/${gadget}.svg`)
      expect({ gadget, icon: isThere(weaponIconUrl(gadget)) }).toEqual({ gadget, icon: true })
    }
  })

  test('a thing without an icon shows none, not the unarmed one', () => {
    expect(renderToStaticMarkup(<WeaponIcon weapon="TablePiece1" className="size-4" />)).toBe('')
  })

  test('an icon says its name unless the name stands beside it', () => {
    expect(renderToStaticMarkup(<WeaponIcon weapon="ProxMine" className="size-4" />)).toContain('alt="Mine"')
    expect(renderToStaticMarkup(<WeaponIcon weapon="ProxMine" className="size-4" isDecorative />)).toContain('alt=""')
  })

  test('a thing without an icon is named where only its icon would stand', () => {
    expect(renderToStaticMarkup(<WeaponMark weapon="TablePiece" />)).toContain('table piece')
  })

  test('a chip with the name of its gadget has that name once', () => {
    const chipOf = (weapon: string, code: string) =>
      renderToStaticMarkup(<MoveChips hits={[{ code, weapon, damage: 10, offsetMs: 0, isTrue: false }]} attacker={1} />)

    expect(chipOf('StickyBomb', 'Sticky Bomb')).toContain('alt=""')
    expect(chipOf('Axe', 'nLight')).toContain('alt="Axe"')
  })
})
