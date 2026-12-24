import type { Mp4Frame } from './mp4'
import { writeMp4 } from './mp4'

export const VIDEO = { width: 1280, height: 720, fps: 60 }

const secondsPerKeyFrame = 2
const framesAhead = 6
// an encoder that failed, or a browser without the event, never says it took a frame
const longestWaitMs = 250

const configFor = (bitrate: number): VideoEncoderConfig => ({
  // high profile, level 3.2: 720p at 60 frames
  codec: 'avc1.640020',
  width: VIDEO.width,
  height: VIDEO.height,
  framerate: VIDEO.fps,
  bitrate,
  avc: { format: 'avc' },
})

// some browsers have the encoder without H.264, such as a Chromium built without it
export async function canMakeVideo(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return false
  }

  try {
    const { supported } = await VideoEncoder.isConfigSupported(configFor(4_000_000))

    return supported ?? false
  } catch {
    return false
  }
}

function bytesOf(buffer: AllowSharedBufferSource): Uint8Array {
  return ArrayBuffer.isView(buffer)
    ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).slice()
    : new Uint8Array(buffer).slice()
}

export type FrameEncoder = {
  isBusy: () => boolean
  // resolves once the encoder took a frame off its queue, or after a while without one
  nextTaken: () => Promise<void>
  add: (canvas: HTMLCanvasElement, index: number) => void
  finish: () => Promise<Blob>
  close: () => void
}

export function createFrameEncoder(bitrate: number): FrameEncoder {
  const frames: Mp4Frame[] = []
  let settings: Uint8Array | undefined
  let failure: Error | undefined

  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      const data = new Uint8Array(chunk.byteLength)
      const description = metadata?.decoderConfig?.description

      chunk.copyTo(data)
      frames.push({ data, timeUs: chunk.timestamp, isKey: chunk.type === 'key' })
      settings ??= description ? bytesOf(description) : undefined
    },
    error: (error) => {
      failure = error
    },
  })

  encoder.configure(configFor(bitrate))

  const add = (canvas: HTMLCanvasElement, index: number) => {
    if (failure) {
      throw failure
    }

    const timestamp = Math.round((index * 1e6) / VIDEO.fps)
    const frame = new VideoFrame(canvas, { timestamp, duration: Math.round(1e6 / VIDEO.fps) })

    encoder.encode(frame, { keyFrame: index % (VIDEO.fps * secondsPerKeyFrame) === 0 })
    frame.close()
  }

  const nextTaken = () =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, longestWaitMs)

      const onTaken = () => {
        clearTimeout(timer)
        resolve()
      }

      encoder.addEventListener('dequeue', onTaken, { once: true })
    })

  const finish = async () => {
    await encoder.flush()

    if (failure || !settings) {
      throw failure ?? new Error('make the video: the encoder gave no settings')
    }

    return writeMp4({ ...VIDEO, settings, frames })
  }

  const close = () => {
    if (encoder.state !== 'closed') {
      encoder.close()
    }
  }

  return { isBusy: () => encoder.encodeQueueSize > framesAhead, nextTaken, add, finish, close }
}
