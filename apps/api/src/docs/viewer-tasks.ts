import tasksText from './content/viewer/tasks.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import type { PageSection } from './page'
import type { ReadmeSection } from './readme-sections'
import { readReadme } from './readme-sections'

const pictureLine = /^!\[[^\]]*\]\([^)]+\)$/m

// a task's picture sits beside its text and code; pictures in a table stay where they are
function renderTask(task: ReadmeSection, markdown: Markdown): string {
  const picture = pictureLine.exec(task.text)?.[0]
  const text = picture ? task.text.replace(picture, '') : task.text
  const heading = renderHeading(3, slugify(task.heading), task.heading)
  const words = `<div class="task-text">${heading}${markdown.block(text).html}</div>`

  return `<section class="task">${words}${picture ? `<div class="task-picture">${markdown.block(picture).html}</div>` : ''}</section>`
}

// every task is on the page; the script shows one at a time, picked from the list
export function renderTasks(markdown: Markdown): { html: string; sections: PageSection[] } {
  const tasks = readReadme(tasksText).sections
  const sections = tasks.map(({ heading }) => ({ id: slugify(heading), text: heading }))
  const links = sections.map(({ id, text }) => `<li><a href="#${id}">${text}</a></li>`)
  const rendered = tasks.map((task) => renderTask(task, markdown))

  return { html: `<div class="tasks"><ul class="task-list">${links.join('')}</ul>${rendered.join('')}</div>`, sections }
}
