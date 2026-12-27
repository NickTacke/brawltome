import { decibelsOf } from './curve'

const SAMPLES = 1024
// quieter than this shows as nothing
const QUIETEST_DB = -48

// createMeter reads how loud a node is, 0 to 1 as people hear it
export function createMeter(context: BaseAudioContext, node: AudioNode): () => number {
  const analyser = new AnalyserNode(context, { fftSize: SAMPLES })
  const samples = new Float32Array(SAMPLES)

  node.connect(analyser)

  return () => {
    analyser.getFloatTimeDomainData(samples)

    const loudest = samples.reduce((top, sample) => Math.max(top, Math.abs(sample)), 0)

    return Math.min(1, Math.max(0, 1 - decibelsOf(loudest) / QUIETEST_DB))
  }
}
