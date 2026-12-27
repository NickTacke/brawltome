// a stand-in for Web Audio that keeps what was started and stopped, on a clock the test moves

type Started = { file: string; atSec: number; rate: number; gain: number; stoppedAtSec?: number }

class Param {
  value: number

  constructor(value = 1) {
    this.value = value
  }

  setValueAtTime(value: number) {
    this.value = value
  }

  linearRampToValueAtTime(value: number) {
    this.value = value
  }

  setTargetAtTime(value: number) {
    this.value = value
  }

  cancelScheduledValues() {
    // nothing is scheduled here
  }
}

class FakeNode extends EventTarget {
  connect(to: unknown) {
    return to
  }

  disconnect() {
    // nothing is connected here
  }
}

class Gain extends FakeNode {
  gain: Param

  constructor(_context: unknown, { gain = 1 } = {}) {
    super()
    this.gain = new Param(gain)
  }
}

export type FakeAudio = {
  // every sound started so far, in order
  started: Started[]
  contexts: FakeContext[]
  // a browser that keeps audio still until the visitor presses something
  waitForPress: () => void
  press: () => void
  // moves the audio's clock, which also ends what stopped
  pass: (sec: number) => void
  restore: () => void
}

// a page before the visitor pressed anything, in a browser that waits for that
let isHeldBack = false

export class FakeContext {
  currentTime = 0
  state = 'suspended'
  destination = new FakeNode()

  resume() {
    this.change(isHeldBack ? this.state : 'running')

    return Promise.resolve()
  }

  suspend() {
    this.change('suspended')

    return Promise.resolve()
  }

  // as in a browser, the state is another one a little later than it was asked for
  private change(state: string) {
    queueMicrotask(() => {
      if (this.state !== 'closed') {
        this.state = state
      }
    })
  }

  close() {
    this.state = 'closed'

    return Promise.resolve()
  }

  // a fake file's bytes are its name
  decodeAudioData(bytes: ArrayBuffer) {
    return Promise.resolve({ name: new TextDecoder().decode(bytes), duration: 1, length: 48_000, numberOfChannels: 1 })
  }
}

export function installFakeAudio(library: unknown): FakeAudio {
  const started: Started[] = []
  const contexts: FakeContext[] = []

  class Source extends FakeNode {
    private readonly name: string
    private readonly rate: number
    private entry: Started | undefined
    private gain = 1

    constructor(_context: unknown, { buffer, playbackRate = 1 }: { buffer: { name: string }; playbackRate?: number }) {
      super()
      this.name = buffer.name
      this.rate = playbackRate
    }

    override connect(to: unknown) {
      this.gain = to instanceof Gain ? to.gain.value : 1

      return to
    }

    start(atSec: number) {
      this.entry = { file: this.name, atSec, rate: this.rate, gain: this.gain }
      started.push(this.entry)
    }

    stop(atSec: number) {
      if (this.entry) {
        this.entry.stoppedAtSec = atSec
      }
    }
  }

  class Context extends FakeContext {
    constructor() {
      super()
      contexts.push(this)
    }
  }

  const answer = (url: string) =>
    Promise.resolve(url.endsWith('/index.json') ? Response.json(library) : new Response(url.split('/').at(-1)))

  const window = new EventTarget()

  isHeldBack = false

  const fakes = {
    window,
    AudioContext: Context,
    GainNode: Gain,
    AudioBufferSourceNode: Source,
    DynamicsCompressorNode: FakeNode,
    BiquadFilterNode: FakeNode,
    AnalyserNode: class extends FakeNode {
      getFloatTimeDomainData(samples: Float32Array) {
        samples.fill(0)
      }
    },
    fetch: answer,
  }

  const { AudioContext, GainNode, AudioBufferSourceNode, DynamicsCompressorNode, BiquadFilterNode, AnalyserNode } =
    globalThis

  const { fetch, window: windowBefore } = globalThis

  const before = {
    AudioContext,
    GainNode,
    AudioBufferSourceNode,
    DynamicsCompressorNode,
    BiquadFilterNode,
    AnalyserNode,
    fetch,
    window: windowBefore,
  }

  Object.assign(globalThis, fakes)

  return {
    started,
    contexts,
    waitForPress: () => {
      isHeldBack = true
    },
    press: () => {
      isHeldBack = false
      window.dispatchEvent(new Event('click'))
    },
    pass: (sec) => {
      for (const context of contexts) {
        context.currentTime += sec
      }
    },
    restore: () => Object.assign(globalThis, before),
  }
}
