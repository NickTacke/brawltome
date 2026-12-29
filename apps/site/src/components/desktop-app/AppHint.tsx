import { Link } from '@tanstack/react-router'

// only on Windows, and only until the visitor has seen the app's page: app-hint.ts marks the document
export function AppHint() {
  return (
    <Link to="/app" className="group hidden text-[0.8125rem] whitespace-nowrap text-soft xl:[[data-app-hint]_&]:block">
      See Elo in game · <span className="font-bold text-strong group-hover:underline">Windows app</span>
    </Link>
  )
}
