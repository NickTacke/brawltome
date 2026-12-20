// each weapon as a few plain strokes, in level units, drawn from the hand towards +x (the caller mirrors it for a
// player facing left). they only have to tell the weapons apart at a glance

type Stroke = (ctx: CanvasRenderingContext2D) => void

function line(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number, width: number) {
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(fromX, fromY)
  ctx.lineTo(toX, toY)
  ctx.stroke()
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

const sword: Stroke = (ctx) => {
  line(ctx, 0, 0, 70, -60, 8)
  line(ctx, -6, -12, 14, 10, 8)
}

const greatsword: Stroke = (ctx) => {
  line(ctx, 0, 0, 95, -85, 14)
  line(ctx, -10, -16, 18, 14, 9)
}

const hammer: Stroke = (ctx) => {
  line(ctx, 0, 0, 40, -60, 8)
  ctx.save()
  ctx.translate(40, -60)
  ctx.rotate(-Math.atan2(60, 40))
  ctx.fillRect(-10, -24, 20, 48)
  ctx.restore()
}

const spear: Stroke = (ctx) => {
  line(ctx, -40, 0, 110, 0, 7)
  ctx.beginPath()
  ctx.moveTo(110, -9)
  ctx.lineTo(132, 0)
  ctx.lineTo(110, 9)
  ctx.fill()
}

const rocketLance: Stroke = (ctx) => {
  ctx.beginPath()
  ctx.moveTo(-10, -14)
  ctx.lineTo(120, -2)
  ctx.lineTo(120, 2)
  ctx.lineTo(-10, 14)
  ctx.fill()
}

const axe: Stroke = (ctx) => {
  line(ctx, -10, 10, 50, -60, 8)
  ctx.beginPath()
  ctx.arc(46, -52, 26, -Math.PI * 0.15, Math.PI * 0.85)
  ctx.fill()
}

const scythe: Stroke = (ctx) => {
  line(ctx, -20, 20, 40, -80, 7)
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.arc(10, -80, 32, -Math.PI * 0.05, -Math.PI * 0.95, true)
  ctx.stroke()
}

const pistols: Stroke = (ctx) => {
  ctx.fillRect(0, -10, 34, 12)
  ctx.fillRect(0, -10, 10, 24)
}

const katars: Stroke = (ctx) => {
  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.lineTo(40, 0)
  ctx.lineTo(0, 10)
  ctx.fill()
}

const bow: Stroke = (ctx) => {
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.arc(-10, 0, 46, -Math.PI * 0.4, Math.PI * 0.4)
  ctx.stroke()
  line(ctx, 3, -44, 3, 44, 2)
}

const fists: Stroke = (ctx) => {
  disc(ctx, 10, 0, 15)
}

const cannon: Stroke = (ctx) => {
  ctx.fillRect(-20, -16, 90, 30)
}

const orb: Stroke = (ctx) => {
  disc(ctx, 22, -10, 18)
}

const chakram: Stroke = (ctx) => {
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(20, -6, 24, 0, Math.PI * 2)
  ctx.stroke()
}

const boots: Stroke = (ctx) => {
  disc(ctx, 4, 0, 10)
}

// items, gadgets and anything else held
const item: Stroke = (ctx) => {
  disc(ctx, 14, 0, 12)
}

const strokes: Record<string, Stroke> = {
  Sword: sword,
  Greatsword: greatsword,
  Hammer: hammer,
  Spear: spear,
  RocketLance: rocketLance,
  Axe: axe,
  Scythe: scythe,
  Pistol: pistols,
  Katar: katars,
  Bow: bow,
  Fists: fists,
  Cannon: cannon,
  Orb: orb,
  Chakram: chakram,
  Boots: boots,
}

// the object classes the game draws a weapon or crate lying around or thrown with, such as a__AnimationWeaponHammer
const weaponObjectPrefix = 'a__AnimationWeapon'

export function weaponOfObject(className: string): string | undefined {
  if (!className.startsWith(weaponObjectPrefix)) {
    return undefined
  }

  return className.slice(weaponObjectPrefix.length)
}

// drawWeapon draws a weapon from the current origin; nothing for Unarmed
export function drawWeapon(ctx: CanvasRenderingContext2D, weapon: string): void {
  if (weapon === 'Unarmed' || weapon === '') {
    return
  }

  const stroke = strokes[weapon] ?? item

  stroke(ctx)
}
