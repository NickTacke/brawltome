import { describe, expect, test } from 'bun:test'
import type { ReactElement, ReactNode } from 'react'
import { isValidElement } from 'react'
import { SiteFooter } from '../src/components/SiteFooter'
import { getRouter } from '../src/router'

type LinkProps = { to?: string; href?: string; children?: ReactNode }

function collectLinks(node: ReactNode, links: LinkProps[] = []): LinkProps[] {
  if (Array.isArray(node)) {
    for (const child of node) {
      collectLinks(child, links)
    }

    return links
  }

  if (!isValidElement(node)) {
    return links
  }

  const { props } = node as ReactElement<LinkProps>

  if (props.to !== undefined || props.href !== undefined) {
    links.push(props)
  }

  return collectLinks(props.children, links)
}

const ownPaths = Object.keys(getRouter().routesByPath)

// a plain anchor reloads the page, which restarts the rail without the visitor's avatar and pins, and so does the back
// button after it
describe('links in the footer', () => {
  const links = collectLinks(SiteFooter())

  test('pages of the site open without a reload', () => {
    const inAppPaths = links.flatMap((link) => (link.to === undefined ? [] : [link.to]))

    expect(inAppPaths).toEqual(['/app', '/privacy', '/terms'])
    for (const path of inAppPaths) {
      expect(ownPaths).toContain(path)
    }
  })

  test('only links that leave the site are plain anchors', () => {
    const anchorTargets = links.flatMap((link) => (link.href === undefined ? [] : [link.href]))

    expect(anchorTargets.length).toBeGreaterThan(0)
    for (const target of anchorTargets) {
      expect(target).toStartWith('https://')
    }
  })
})
