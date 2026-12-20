variable "NEXT_PUBLIC_API_URL" {
  default = "https://api.brawltome.app"
}

variable "NEXT_PUBLIC_TURNSTILE_SITE_KEY" {
  default = "test-site-key"
}

variable "NEXT_PUBLIC_ANALYTICS_ENABLED" {
  default = "false"
}

# set on master to push every release image as ghcr.io/nicktacke/brawltome-<target>:<IMAGE_TAG>
variable "IMAGE_TAG" {
  default = ""
}

variable "GITHUB_SHA" {
  default = ""
}

variable "release_targets" {
  default = [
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

group "default" {
  targets = concat(["postgres"], release_targets)
}

group "release" {
  targets = release_targets
}

# one build graph for every target, so the shared install, build and runtime stages run once and the images share
# their layers
target "image" {
  name = stage
  matrix = {
    stage = concat(["postgres"], release_targets)
  }
  context = "."
  target = stage
  args = {
    NEXT_PUBLIC_API_URL = NEXT_PUBLIC_API_URL
    NEXT_PUBLIC_TURNSTILE_SITE_KEY = NEXT_PUBLIC_TURNSTILE_SITE_KEY
    NEXT_PUBLIC_ANALYTICS_ENABLED = NEXT_PUBLIC_ANALYTICS_ENABLED
  }
  tags = IMAGE_TAG == "" ? [] : ["ghcr.io/nicktacke/brawltome-${stage}:${IMAGE_TAG}"]
  labels = IMAGE_TAG == "" ? {} : {
    "org.opencontainers.image.revision" = GITHUB_SHA
    "org.opencontainers.image.source" = "https://github.com/NickTacke/brawltome"
  }
  cache-from = ["type=gha,scope=${stage}"]
  cache-to = IMAGE_TAG == "" ? [] : ["type=gha,scope=${stage},mode=max"]
}
