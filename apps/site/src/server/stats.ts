import { createServerFn } from '@tanstack/react-start'
import { loadStats } from './load-stats'

export const getStats = createServerFn({ method: 'GET' }).handler(() => loadStats())
