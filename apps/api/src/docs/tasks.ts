import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import type { PageSection } from './page'
import type { ReadmeSection } from './readme-sections'
import { readReadme } from './readme-sections'

// a picture on a line of its own, or the block of what the code prints
const resultPart = /^!\[[^\]]*\]\([^)]+\)$|^```\w+ Console\n[\s\S]*?^```$/m

// a task's result sits beside its text and code; pictures in a table stay where they are
function renderTask(task: ReadmeSection, markdown: Markdown): string {
  const result = resultPart.exec(task.text)?.[0]
  const text = result ? task.text.replace(result, '') : task.text
  const heading = renderHeading(3, slugify(task.heading), task.heading)
  const words = `<div class="task-text">${heading}${markdown.block(text).html}</div>`

  return `<section class="task">${words}${result ? `<div class="task-result">${markdown.block(result).html}</div>` : ''}</section>`
}

// every task is on the page; the script shows one at a time, picked from the list
export function renderTasks(tasksText: string, markdown: Markdown): { html: string; sections: PageSection[] } {
  const tasks = readReadme(tasksText).sections
  const sections = tasks.map(({ heading }) => ({ id: slugify(heading), text: heading }))
  const links = sections.map(({ id, text }) => `<li><a href="#${id}">${text}</a></li>`)
  const rendered = tasks.map((task) => renderTask(task, markdown))

  return { html: `<div class="tasks"><ul class="task-list">${links.join('')}</ul>${rendered.join('')}</div>`, sections }
}
