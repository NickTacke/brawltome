import { afterAll, afterEach, beforeAll, beforeEach } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'

type DomOptions = Parameters<typeof GlobalRegistrator.register>[0]

// gives the tests of the file a browser's globals, and takes them away after the last one
export function installDom(options?: DomOptions) {
  beforeAll(() => {
    GlobalRegistrator.register(options)
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  })

  afterAll(async () => {
    await GlobalRegistrator.unregister()
  })
}

// also gives each test an empty element on the page, with a react root to render into
export function installDomRoot(options?: DomOptions) {
  let root: Root
  let container: HTMLElement

  installDom(options)

  beforeEach(() => {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
  })

  return {
    get root() {
      return root
    },
    get container() {
      return container
    },
  }
}
