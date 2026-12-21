// the guide is imported as text, `with { type: 'text' }`
declare module '*.md' {
  const text: string

  export default text
}

// the page script is a real file so it is linted, and is inlined as text the same way
declare module '*/script.js' {
  const text: string

  export default text
}
