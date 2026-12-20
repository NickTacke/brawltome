import { StartClient } from '@tanstack/react-start/client'
import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { reportCaughtError, watchTabErrors } from './components/errors/tab-client-errors'

// the framework's client entry plus two error hooks; neither changes what a visitor sees
watchTabErrors()

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
    { onCaughtError: reportCaughtError },
  )
})
