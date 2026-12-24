const invitePattern = /^[A-Za-z0-9-]+$/

// guilds type the code themselves, some with the slash of the link in front or a space behind
export function discordInviteUrl(code: string | null): string | null {
  const bareCode = code?.trim().replace(/^\/+/, '') ?? ''

  return invitePattern.test(bareCode) ? `https://discord.gg/${bareCode}` : null
}
