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
  tags = IMAGE_TAG == "" ? [] : ["ghcr.io/nicktacke/brawltome-${stage}:${IMAGE_TAG}"]
  labels = IMAGE_TAG == "" ? {} : {
    "org.opencontainers.image.revision" = GITHUB_SHA
    "org.opencontainers.image.source" = "https://github.com/NickTacke/brawltome"
  }
  cache-from = ["type=gha,scope=${stage}"]
  cache-to = IMAGE_TAG == "" ? [] : ["type=gha,scope=${stage},mode=max"]
}
