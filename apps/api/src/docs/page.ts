import type { Heading } from './markdown'

// an endpoint's section also says its method and path, for the sidebar and the search
// names are what it lists, so the search finds the section by them
export type PageSection = Heading & { method?: string; path?: string; names?: string[] }

// searchOnly are parts the search finds and the sidebar leaves out. styles are the page's own
export type PageContent = {
  title: string
  html: string
  sections: PageSection[]
  searchOnly?: PageSection[]
  styles?: string
}
