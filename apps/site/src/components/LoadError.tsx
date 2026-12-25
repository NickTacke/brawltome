// a fixed message, the error itself is for the server log
export function LoadError({ title, retryHref }: { title: string; retryHref: string }) {
  return (
    <div className="py-16">
      <h1 className="text-heading font-semibold">{title}</h1>
      <p className="mt-2 text-soft">Something went wrong on our side. It's usually back in a moment.</p>
      <a href={retryHref} className="mt-4 inline-block text-primary underline underline-offset-4">
        Try again
      </a>
    </div>
  )
}
