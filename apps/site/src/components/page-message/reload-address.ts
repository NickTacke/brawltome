// the address a page was asked at, to ask for it again. two slashes at the start would name another site
export function reloadAddress(pathname: string, searchText: string): string {
  const path = pathname.replace(/^\/+/, '')

  return `/${path}${searchText}`
}
