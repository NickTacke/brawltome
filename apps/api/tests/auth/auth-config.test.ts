import { describe, expect, test } from 'bun:test'
import { readAuthConfig } from '../../src/auth/auth-config'

const productionEnv = {
  NODE_ENV: 'production',
  CORS_ORIGIN: 'https://brawltome.app, https://www.brawltome.app',
  DISCORD_CLIENT_ID: 'client-id',
  DISCORD_CLIENT_SECRET: 'client-secret',
  DISCORD_REDIRECT_URI: 'https://api.brawltome.app/auth/discord/callback',
  WEB_ORIGIN: 'https://brawltome.app',
  STEAM_RETURN_URL: 'https://api.brawltome.app/auth/steam/callback',
  STEAM_REALM: 'https://api.brawltome.app',
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
} as const

const requiredSettings = Object.keys(productionEnv).filter((name) => name !== 'NODE_ENV')

describe('readAuthConfig', () => {
  test('reads every setting in production', () => {
    expect(readAuthConfig(productionEnv)).toEqual({
      corsOrigins: ['https://brawltome.app', 'https://www.brawltome.app'],
      discordClientId: 'client-id',
      discordClientSecret: 'client-secret',
      discordRedirectUri: 'https://api.brawltome.app/auth/discord/callback',
      webOrigin: 'https://brawltome.app',
      steamReturnUrl: 'https://api.brawltome.app/auth/steam/callback',
      steamRealm: 'https://api.brawltome.app',
      turnstileSecretKey: 'turnstile-secret',
    })
  })

  for (const name of requiredSettings) {
    test(`refuses to start in production without ${name}`, () => {
      const missing = { ...productionEnv, [name]: undefined }
      const empty = { ...productionEnv, [name]: '' }

      expect(() => readAuthConfig(missing)).toThrow(`${name} is required in production`)
      expect(() => readAuthConfig(empty)).toThrow(`${name} is required in production`)
    })
  }

  test('refuses to start when the allowed origins list has no origins', () => {
    expect(() => readAuthConfig({ ...productionEnv, CORS_ORIGIN: ' , ' })).toThrow('CORS_ORIGIN lists no origins')
  })

  test('falls back to local values outside production', () => {
    expect(readAuthConfig({ NODE_ENV: 'development' })).toEqual({
      corsOrigins: ['http://localhost:3001'],
      discordClientId: '',
      discordClientSecret: '',
      discordRedirectUri: 'http://localhost:3000/auth/discord/callback',
      webOrigin: 'http://localhost:3001',
      steamReturnUrl: 'http://localhost:3000/auth/steam/callback',
      steamRealm: 'http://localhost:3000',
      turnstileSecretKey: null,
    })
  })

  test('uses the first allowed origin as the web origin when none is set locally', () => {
    const config = readAuthConfig({ CORS_ORIGIN: 'http://localhost:4000,http://localhost:3001' })

    expect(config.webOrigin).toBe('http://localhost:4000')
  })
})
