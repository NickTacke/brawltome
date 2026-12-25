import { describe, expect, test } from 'bun:test'
import { RailLink, railItems } from '../src/components/AppRail'
import { AccountLink } from '../src/components/rail/AccountLink'
import { getRouter } from '../src/router'

type Element = { props: { to: string; reloadDocument?: boolean } }

const ownPaths = Object.keys(getRouter().routesByPath)

// a full page load restarts the rail without the visitor's avatar and pins, so links within this app must not reload
describe('links in the rail', () => {
  test.each(railItems.map((item) => [item.to, item]))('the link to %s goes to a page of this app', (path) => {
    expect(ownPaths).toContain(path)
  })

  test.each(railItems.map((item) => [item.to, item]))('the link to %s stays in the app', (_, item) => {
    expect((RailLink(item) as unknown as Element).props.reloadDocument).toBeUndefined()
  })

  test('the account link stays in the app', () => {
    const link = AccountLink({ className: '' }) as unknown as Element

    expect(ownPaths).toContain(link.props.to)
    expect(link.props.reloadDocument).toBeUndefined()
  })
})
