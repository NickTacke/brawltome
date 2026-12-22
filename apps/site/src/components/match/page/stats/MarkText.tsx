// a move's name inside its mark. one that doesn't fit wraps onto a second line, which the mark hides
export function MarkText({ children }: { children: string }) {
  return (
    <span className="flex h-full flex-wrap overflow-hidden">
      <span className="h-full w-0" />
      <span className="flex h-full items-center px-1.5 text-xs leading-none font-semibold whitespace-nowrap text-strong max-sm:px-0.5 max-sm:text-[0.6875rem] max-sm:tracking-tight">
        {children}
      </span>
    </span>
  )
}
