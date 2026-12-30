export function AccountRow({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  return (
    <div className="setting-row account-row">
      <span className="account-text">
        <span className="setting">{name}</span>
        <small>Signed in</small>
      </span>
      <button type="button" className="text-button" onClick={onSignOut}>
        Sign out
      </button>
    </div>
  )
}
