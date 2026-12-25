import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from 'tailwindcss'

export const sourceRoot = join(import.meta.dir, '../src')
const tailwindStylesheet = Bun.resolveSync('tailwindcss/index.css', import.meta.dir)

// the css the site's own stylesheet makes of these classes
export async function compileClasses(classNames: string[]): Promise<string> {
  const stylesheet = readFileSync(join(sourceRoot, 'styles.css'), 'utf8')

  const compiler = await compile(stylesheet, {
    base: sourceRoot,
    loadStylesheet: async (_id, base) => ({
      path: tailwindStylesheet,
      base,
      content: readFileSync(tailwindStylesheet, 'utf8'),
    }),
  })

  return compiler.build(classNames)
}
