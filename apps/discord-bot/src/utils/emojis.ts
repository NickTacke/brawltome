import type { REST } from 'discord.js'
import { Routes } from 'discord.js'
import { discordTelemetry } from '../lib/telemetry'

interface DiscordEmoji {
  id: string
  name: string
}

let emojiCache: Map<string, DiscordEmoji> | null = null
let restClient: REST | null = null
let appClientId: string | null = null

function hasItems(response: unknown): response is { items: unknown[] } {
  return typeof response === 'object' && response !== null && 'items' in response && Array.isArray(response.items)
}

function isDiscordEmoji(value: unknown): value is DiscordEmoji {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return 'id' in value && typeof value.id === 'string' && 'name' in value && typeof value.name === 'string'
}

export async function initEmojis(rest: REST, clientId: string): Promise<void> {
  restClient = rest
  appClientId = clientId
  await loadEmojis()
}

export async function loadEmojis(): Promise<Map<string, DiscordEmoji>> {
  if (!restClient || !appClientId) {
    discordTelemetry.logger.warn('discord.emojis.not_initialized')

    return new Map()
  }

  try {
    const response = await restClient.get(Routes.applicationEmojis(appClientId))

    if (!hasItems(response)) {
      throw new Error(`load application emojis for ${appClientId}: the response has no items list`)
    }

    const emojis = response.items.filter(isDiscordEmoji)

    emojiCache = new Map(emojis.map((emoji) => [emoji.name, emoji]))
    discordTelemetry.logger.info('discord.emojis.loaded', { emojiCount: emojiCache.size })

    return emojiCache
  } catch (error) {
    discordTelemetry.logger.error('discord.emojis.failed', error)
    emojiCache = new Map()

    return emojiCache
  }
}

export function getEmoji(name: string, fallback = ''): string {
  if (!emojiCache) {
    return fallback
  }

  const emoji = emojiCache.get(name)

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

export function getEmojiCount(): number {
  return emojiCache?.size || 0
}

export function getEmojiCache(): Map<string, DiscordEmoji> | null {
  return emojiCache
}
