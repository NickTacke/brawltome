import { createServerFn } from '@tanstack/react-start'
import { loadLearn } from './load-learn'

export const getLearn = createServerFn({ method: 'GET' }).handler(() => loadLearn())
