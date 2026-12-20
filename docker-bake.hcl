variable "NEXT_PUBLIC_API_URL" {
  default = "https://api.brawltome.app"
}

variable "NEXT_PUBLIC_TURNSTILE_SITE_KEY" {
  default = "test-site-key"
}

variable "NEXT_PUBLIC_ANALYTICS_ENABLED" {
  default = ""
}

group "default" {
  targets = ["image"]
}

# one build graph for every target, so the shared install and build stages run once
target "image" {
  name = stage
  matrix = {
    stage = [
      "postgres",
      "migration",
      "dead-letter-role",
      "dead-letter-cli",
      "api",
      "web",
      "site",
      "operations-worker",
      "discord-bot",
      "replay-worker",
    ]
  }
  context = "."
  target = stage
  args = {
    NEXT_PUBLIC_API_URL = NEXT_PUBLIC_API_URL
    NEXT_PUBLIC_TURNSTILE_SITE_KEY = NEXT_PUBLIC_TURNSTILE_SITE_KEY
    NEXT_PUBLIC_ANALYTICS_ENABLED = NEXT_PUBLIC_ANALYTICS_ENABLED
  }
  # master pushes each image with a cache of the same name
  cache-from = ["type=gha,scope=${stage}"]
}
