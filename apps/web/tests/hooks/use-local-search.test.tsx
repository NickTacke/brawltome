import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { useLocalSearch } from '../../src/hooks/useLocalSearch'

function Search({ isEnabled }: { isEnabled: boolean }) {
  const { isSearching } = useLocalSearch('shadow', 'palette', { isActive: true, isEnabled })

  return <output>{isSearching ? 'searching' : 'idle'}</output>
}

describe('useLocalSearch', () => {
  test('searches a long enough query while enabled', () => {
    expect(renderToStaticMarkup(<Search isEnabled />)).toBe('<output>searching</output>')
  })

  test('does not search while disabled, such as a closed palette', () => {
    expect(renderToStaticMarkup(<Search isEnabled={false} />)).toBe('<output>idle</output>')
  })
})
