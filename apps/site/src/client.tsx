import { StartClient } from '@tanstack/react-start/client'
import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { reportCaughtError, watchTabErrors } from './components/errors/tab-client-errors'
import { surviveTranslatedTexts } from './components/errors/translated-page'

// the framework's client entry plus two error hooks and a net for translated pages. all a visitor sees of them is a
// reload when a file is missing
watchTabErrors()
surviveTranslatedTexts(Node.prototype)

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
    { onCaughtError: reportCaughtError },
  )
})
