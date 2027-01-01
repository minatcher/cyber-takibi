export default async function AudioAnalyze() {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    if (typeof window !== 'undefined') {
      window.console.warn('Microphone access is not supported')
    }
    return null
  }

  let stream = null
  let audioContext = null

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    })

    if (!window.AudioContext) {
      throw new Error('AudioContext is not supported')
    }

    audioContext = new window.AudioContext()
    if (audioContext.state === 'suspended') {
      await audioContext.resume()
    }

    const audioSource = audioContext.createMediaStreamSource(stream)
    const analyzer = audioContext.createAnalyser()
    analyzer.fftSize = 2048
    audioSource.connect(analyzer)

    return {
      analyzer,
      waveform: new Float32Array(analyzer.fftSize),
      stream,
      audioContext,
    }
  } catch (error) {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop())
    }
    if (audioContext && audioContext.state !== 'closed') {
      audioContext.close().catch((closeError) => {
        window.console.warn('Unable to close AudioContext', closeError)
      })
    }
    window.console.warn('Unable to initialize microphone input', error)
    return null
  }
}

export function getRms(audioData) {
  if (!audioData || !audioData.waveform.length) {
    return 0
  }

  audioData.analyzer.getFloatTimeDomainData(audioData.waveform)
  let sum = 0
  for (const sample of audioData.waveform) {
    sum += sample * sample
  }

  return Math.min(1, Math.sqrt(sum / audioData.waveform.length))
}
