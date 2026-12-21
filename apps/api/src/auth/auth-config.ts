import type { AuthConfig } from './routes'

type Env = Record<string, string | undefined>

export type ApiAuthConfig = AuthConfig & {
  corsOrigins: string[]
  // null only outside production, where every challenge passes
  turnstileSecretKey: string | null
}

type SettingName =
  | 'CORS_ORIGIN'
  | 'DISCORD_CLIENT_ID'
  | 'DISCORD_CLIENT_SECRET'
  | 'DISCORD_REDIRECT_URI'
  | 'WEB_ORIGIN'
  | 'STEAM_RETURN_URL'
  | 'STEAM_REALM'
  | 'TURNSTILE_SECRET_KEY'

// production refuses to start without a setting, anywhere else it falls back to the local dev value
function readSetting(env: Env, name: SettingName, localFallback: string): string {
  const value = env[name]

  if (value) {
    return value
  }

  if (env.NODE_ENV === 'production') {
    throw new Error(`${name} is required in production`)
  }

  return localFallback
}

export function readAuthConfig(env: Env): ApiAuthConfig {
  const corsOrigins = readSetting(env, 'CORS_ORIGIN', 'http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)

  if (corsOrigins.length === 0) {
    throw new Error('CORS_ORIGIN lists no origins')
  }

  const turnstileSecretKey = readSetting(env, 'TURNSTILE_SECRET_KEY', '')

  return {
    corsOrigins,
    discordClientId: readSetting(env, 'DISCORD_CLIENT_ID', ''),
    discordClientSecret: readSetting(env, 'DISCORD_CLIENT_SECRET', ''),
    discordRedirectUri: readSetting(env, 'DISCORD_REDIRECT_URI', 'http://localhost:3000/auth/discord/callback'),
    webOrigin: readSetting(env, 'WEB_ORIGIN', corsOrigins[0] ?? 'http://localhost:3001'),
    steamReturnUrl: readSetting(env, 'STEAM_RETURN_URL', 'http://localhost:3000/auth/steam/callback'),
    steamRealm: readSetting(env, 'STEAM_REALM', 'http://localhost:3000'),
    turnstileSecretKey: turnstileSecretKey === '' ? null : turnstileSecretKey,
  }
}
