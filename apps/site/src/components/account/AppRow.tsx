import { Link } from '@tanstack/react-router'
import { buttonStyle, sectionTitleStyle } from './account-styles'

export function AppRow() {
  return (
    <section className="flex min-h-11 items-center justify-between gap-4">
      <h2 className={sectionTitleStyle}>Windows app</h2>
      <Link to="/app" className={buttonStyle}>
        Download
      </Link>
    </section>
  )
}
