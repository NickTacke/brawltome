import type { ErrorComponentProps } from '@tanstack/react-router'
import { PageLoadError } from '../page-message/LoadError'
import { useForgetFailure } from './use-load-again'

// for a visitor who had no matches on screen that could stay
export function MatchesLoadError({ error }: ErrorComponentProps) {
  useForgetFailure(error)

  return <PageLoadError />
}
