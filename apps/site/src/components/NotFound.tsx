import { Link } from '@tanstack/react-router'

export function NotFound() {
  return (
    <div className="py-16">
      <h1 className="text-heading font-semibold">Page not found</h1>
      <p className="mt-2 text-soft">There's nothing at this address.</p>
      <Link to="/" className="mt-4 inline-block text-primary underline underline-offset-4">
        Back home
      </Link>
    </div>
  )
}
