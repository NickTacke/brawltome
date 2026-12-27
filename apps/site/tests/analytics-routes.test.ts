import { expect, test } from 'bun:test'
import { analyticsRoutes } from '@brawltome/telemetry/analytics-labels'
import { Glob } from 'bun'

// `leaderboard_.guilds.tsx` is the page /leaderboard/guilds. a file ending in .ts is no page
function pathOf(fileName: string): string {
  const path = fileName
    .replace(/\.tsx$/, '')
    .replace(/^index$/, '')
    .replaceAll('_.', '/')
    .replaceAll('.', '/')
    .replaceAll(/\$(\w+)/g, '[$1]')

  return `/${path}`
}

test('page views name every page of the site, so none is counted under other', () => {
  const files = [...new Glob('*.tsx').scanSync(`${import.meta.dir}/../src/routes`)]
  const paths = files.filter((file) => file !== '__root.tsx').map(pathOf)
  const labels: readonly string[] = analyticsRoutes

  expect(paths).toContain('/match/[id]')
  expect(paths.filter((path) => !labels.includes(path))).toEqual([])
})
