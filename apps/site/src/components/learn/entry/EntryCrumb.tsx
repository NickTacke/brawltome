import { Link } from '@tanstack/react-router'
import type { CodexEntry } from '../codex/codex'
import { crumbLink } from '../PicturePage'

// back to the strings of its weapon
export function EntryCrumb({ entry }: { entry: CodexEntry }) {
  return (
    <>
      <span>Combos</span>
      <span aria-hidden="true">/</span>
      <Link to="/learn" search={{ weapon: entry.weapon.toLowerCase() }} hash="combos" className={crumbLink}>
        {entry.weapon}
      </Link>
    </>
  )
}
