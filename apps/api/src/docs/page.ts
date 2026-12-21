import type { Heading } from './markdown'

// an endpoint's section also says its method and path, for the sidebar and the search
export type PageSection = Heading & { method?: string; path?: string }

// a linear page reads top to bottom in one column, as a README was written
export type PageContent = { title: string; html: string; sections: PageSection[]; isLinear?: boolean }
