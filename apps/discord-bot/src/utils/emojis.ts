import type { REST } from 'discord.js'
import { Routes } from 'discord.js'
import { discordTelemetry } from '../lib/telemetry'

interface DiscordEmoji {
  id: string
  name: string
}

let emojiCache: Map<string, DiscordEmoji> | null = null

function hasItems(response: unknown): response is { items: unknown[] } {
  return typeof response === 'object' && response !== null && 'items' in response && Array.isArray(response.items)
}

function isDiscordEmoji(value: unknown): value is DiscordEmoji {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return 'id' in value && typeof value.id === 'string' && 'name' in value && typeof value.name === 'string'
}

export async function loadEmojis(rest: REST, clientId: string): Promise<void> {
  try {
    const response = await rest.get(Routes.applicationEmojis(clientId))

    if (!hasItems(response)) {
      throw new Error(`load application emojis for ${clientId}: the response has no items list`)
    }

    const emojis = response.items.filter(isDiscordEmoji)

    emojiCache = new Map(emojis.map((emoji) => [emoji.name, emoji]))
    discordTelemetry.logger.info('discord.emojis.loaded', { emojiCount: emojiCache.size })
  } catch (error) {
    discordTelemetry.logger.error('discord.emojis.failed', error)
    emojiCache = new Map()
  }
}

export function findEmoji(name: string): DiscordEmoji | undefined {
  return emojiCache?.get(name)
}

export function getEmoji(name: string, fallback = ''): string {
  const emoji = findEmoji(name)

  if (emoji) {
    return `<:${emoji.name}:${emoji.id}>`
  }

  return fallback
}

export function getBannerEmoji(tier: string | null): string {
  const baseTier = tier?.split(' ')[0]?.toLowerCase() || 'unranked'

  return getEmoji(`banner_${baseTier}`, getTierFallback(baseTier))
}

function getTierFallback(tier: string): string {
  const fallbacks: Record<string, string> = {
    valhallan: '👑',
    diamond: '💎',
    platinum: '✨',
    gold: '🥇',
    silver: '🥈',
    bronze: '🥉',
    tin: '⚪',
    unranked: '➖',
  }

  return fallbacks[tier] || '➖'
}
