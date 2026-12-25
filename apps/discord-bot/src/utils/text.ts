import { escapeMarkdown } from 'discord.js'

export function escapeDiscordText(value: string): string {
  return escapeMarkdown(value, { maskedLink: true }).replaceAll('@', '@\u200b')
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) {
    return str
  }

  return `${str.slice(0, maxLength - 3)}...`
}
