const copiedLabelMs = 1500
const readingLinePx = 120
const exampleKey = 'docs-example'

// storage throws when the browser blocks it; the choice then lasts for this page only
function readStored(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}

// the icons are templates in the page, drawn on the server like every other icon
function showCopyState(button, state, label) {
  button.replaceChildren(document.getElementById(`icon-${state}`).content.cloneNode(true))
  button.dataset.state = state
  button.ariaLabel = label
  button.title = label
}

// a second click restarts the wait, so the tick doesn't flip back early
const copyResets = new WeakMap()

async function copyCode(block, button) {
  try {
    await navigator.clipboard.writeText(block.querySelector('pre').textContent)
    showCopyState(button, 'copied', 'Copied')
  } catch {
    showCopyState(button, 'failed', 'Copy failed')
  }

  clearTimeout(copyResets.get(button))

  const reset = setTimeout(() => {
    showCopyState(button, 'copy', 'Copy')
  }, copiedLabelMs)

  copyResets.set(button, reset)
}

function addCopyButton(block) {
  const button = document.createElement('button')

  button.type = 'button'
  button.className = 'copy'
  showCopyState(button, 'copy', 'Copy')

  button.addEventListener('click', () => {
    void copyCode(block, button)
  })

  block.querySelector('.code-head').append(button)
}

function selectTab(group, label) {
  const tabs = [...group.querySelectorAll('.code-tabs-bar button')]
  const blocks = group.querySelectorAll('.code-block')

  if (!tabs.some((tab) => tab.textContent === label)) {
    return
  }

  tabs.forEach((tab, index) => {
    const isSelected = tab.textContent === label

    tab.setAttribute('aria-pressed', String(isSelected))
    blocks[index].hidden = !isSelected
  })
}

// one choice for every endpoint; the clicked tab stays where it is while blocks above it change height
function selectExample(label, clickedTab) {
  const topBefore = clickedTab.getBoundingClientRect().top

  for (const group of document.querySelectorAll('.code-tabs')) {
    selectTab(group, label)
  }

  window.scrollBy(0, clickedTab.getBoundingClientRect().top - topBefore)
  store(exampleKey, label)
}

function addTabs(group) {
  const labels = [...group.querySelectorAll('.code-label')].map((label) => label.textContent)

  if (labels.length < 2) {
    return
  }

  const bar = document.createElement('div')

  bar.className = 'code-tabs-bar'

  for (const label of labels) {
    const tab = document.createElement('button')

    tab.type = 'button'
    tab.textContent = label
    tab.addEventListener('click', () => selectExample(label, tab))
    bar.append(tab)
  }

  group.prepend(bar)
  group.classList.add('is-tabbed')
  selectTab(group, labels[0])
  selectTab(group, readStored(exampleKey))
}

function watchSections() {
  const links = [...document.querySelectorAll('.sidebar [aria-current="page"] + ul a')]
  const sections = links.map((link) => document.getElementById(link.hash.slice(1))).filter(Boolean)

  // sections side by side start on one line; there the one the address names is the current one, else the first
  function pickOnLine(section) {
    const top = section?.getBoundingClientRect().top
    const onLine = sections.filter((candidate) => candidate.getBoundingClientRect().top === top)

    return onLine.find((candidate) => `#${candidate.id}` === location.hash) ?? onLine[0]
  }

  function markCurrentSection() {
    const isAtEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
    const passed = sections.filter((section) => section.getBoundingClientRect().top <= readingLinePx)
    const current = pickOnLine(isAtEnd ? sections.at(-1) : passed.at(-1))

    for (const link of links) {
      const isCurrent = current !== undefined && link.hash === `#${current.id}`

      if (isCurrent) {
        link.setAttribute('aria-current', 'location')
      } else {
        link.removeAttribute('aria-current')
      }
    }
  }

  window.addEventListener('scroll', markCurrentSection, { passive: true })
  window.addEventListener('hashchange', markCurrentSection)
  markCurrentSection()
}

function isTyping(target) {
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

function filterEntries(dialog) {
  const words = dialog.querySelector('input').value.toLowerCase().split(/\s+/).filter(Boolean)
  const entries = [...dialog.querySelectorAll('li')]

  for (const entry of entries) {
    const text = entry.textContent.toLowerCase()

    entry.hidden = !words.every((word) => text.includes(word))
  }

  dialog.querySelector('.search-empty').hidden = entries.some((entry) => !entry.hidden)
}

function openSearch(dialog) {
  dialog.querySelector('input').value = ''
  filterEntries(dialog)
  dialog.showModal()
}

// the arrow keys walk from the input down the entries that are left, and back up
function handleSearchKey(dialog, event) {
  const input = dialog.querySelector('input')
  const links = [...dialog.querySelectorAll('li:not([hidden]) a')]
  const stops = [input, ...links]
  const steps = { ArrowDown: 1, ArrowUp: -1 }

  if (event.key in steps) {
    event.preventDefault()
    stops[stops.indexOf(document.activeElement) + steps[event.key]]?.focus()
  }

  if (event.key === 'Enter' && event.target === input) {
    links[0]?.click()
  }
}

function handlePageKey(dialog, event) {
  const isCommand = event.key === 'k' && (event.ctrlKey || event.metaKey)
  const isSlash = event.key === '/' && !isTyping(event.target)

  // the browser's own Ctrl+K would take focus away from the open search
  if (dialog.open && isCommand) {
    event.preventDefault()

    return
  }

  if (dialog.open || !(isCommand || isSlash)) {
    return
  }

  event.preventDefault()
  openSearch(dialog)
}

function addSearch(dialog) {
  const button = document.querySelector('.search-open')

  dialog.querySelector('input').addEventListener('input', () => filterEntries(dialog))
  dialog.addEventListener('keydown', (event) => handleSearchKey(dialog, event))
  document.addEventListener('keydown', (event) => handlePageKey(dialog, event))

  dialog.addEventListener('click', (event) => {
    const isOutside = event.target === dialog

    if (isOutside || event.target.closest('a')) {
      dialog.close()
    }
  })

  button.hidden = false
  button.addEventListener('click', () => openSearch(dialog))
}

function showAllLabel(pre) {
  return `Show all ${pre.textContent.trimEnd().split('\n').length} lines`
}

// matches the media query that caps an answer's height in styles.ts
const wideLayout = window.matchMedia('(min-width: 1280px)')

// in the wide layout a long answer is cut to the panel's height; the foot says so and opens it
function addAnswerFoot(example) {
  const pre = example.querySelector('pre.code')
  const foot = document.createElement('button')

  foot.type = 'button'
  foot.className = 'answer-foot'
  foot.textContent = showAllLabel(pre)
  foot.ariaExpanded = 'false'

  foot.addEventListener('click', () => {
    const isOpen = example.classList.toggle('is-open')

    foot.textContent = isOpen ? 'Show less' : showAllLabel(pre)
    foot.ariaExpanded = String(isOpen)

    if (!isOpen) {
      example.scrollIntoView({ block: 'nearest' })
    }
  })

  const showFootWhenCut = () => {
    const isCut = pre.scrollHeight > pre.clientHeight

    foot.hidden = !wideLayout.matches || (!example.classList.contains('is-open') && !isCut)
  }

  new ResizeObserver(showFootWhenCut).observe(pre)
  wideLayout.addEventListener('change', showFootWhenCut)
  example.querySelector('.code-block').append(foot)
}

// the tasks are one below the other until here; from now on the list shows one at a time
function addTasks(group) {
  const links = [...group.querySelectorAll('.task-list a')]
  const tasks = [...group.querySelectorAll('.task')]

  function show(hash) {
    const picked = links.findIndex((link) => link.hash === hash)

    if (picked === -1) {
      return
    }

    links.forEach((link, index) => {
      link.ariaCurrent = index === picked ? 'true' : null
      tasks[index].hidden = index !== picked
    })
  }

  // the page stays where it is, as the task appears beside the list
  group.querySelector('.task-list').addEventListener('click', (event) => {
    const link = event.target.closest('a')

    if (link && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      history.replaceState(null, '', link.hash)
      show(link.hash)
    }
  })

  window.addEventListener('hashchange', () => show(location.hash))
  group.classList.add('shows-one')
  show(links[0].hash)
  show(location.hash)

  // the task the address names was further down before the others were hidden
  if (tasks.some((task) => !task.hidden && task.querySelector(`[id="${location.hash.slice(1)}"]`))) {
    group.scrollIntoView()
  }
}

function closeMenuOnLinkClick() {
  const toggle = document.querySelector('.menu-toggle')

  document.querySelector('#navigation').addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      toggle.checked = false
    }
  })
}

if (navigator.clipboard) {
  document.querySelectorAll('.code-block').forEach(addCopyButton)
}

document.querySelectorAll('.code-tabs').forEach(addTabs)
document.querySelectorAll('.answer-example').forEach(addAnswerFoot)
document.querySelectorAll('.tasks').forEach(addTasks)
watchSections()
addSearch(document.querySelector('dialog.search'))
closeMenuOnLinkClick()
