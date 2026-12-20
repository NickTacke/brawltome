import { resolve } from 'node:path'

const siteFixtures = resolve(import.meta.dir, '../../../../apps/site/tests/fixtures')

export function siteFixturePath(name: string): string {
  return resolve(siteFixtures, `${name}.insights.json`)
}
