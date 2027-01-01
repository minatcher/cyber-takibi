<template>
  <section class="artwork">
    <canvas
      ref="canvas"
      class="artwork__canvas"
      :style="{
        maxWidth: width + resizeRange + 'px',
        minWidth: width - resizeRange + 'px',
      }"
    ></canvas>
  </section>
</template>

<script>
import { mapGetters } from 'vuex'
import Common from './Common'
import Fire from './Fire'
import AudioAnalyze, { getRms } from './AudioAnalyze'
export default {
  name: 'ArtworkIndex',
  props: {
    soundToggle: {
      type: Boolean,
      default: false,
    },
    micToggle: {
      type: Boolean,
      default: false,
    },
  },
  data() {
    return {
      width: undefined,
      minWidth: 600,
      resizeRange: 250,
    }
  },
  watch: {
    soundToggle(enabled) {
      this.setFireSound(enabled)
    },
    micToggle(enabled) {
      if (enabled) {
        this.enableMicrophone()
      } else {
        this.disableMicrophone()
      }
    },
  },
  created() {
    this.weather = null
    this.uniforms = {
      noiseScale: null,
      magnitude: 1.14,
      gain: 0.7,
      windTilt: 0,
      flameScale: 1,
      fireStrength: 1,
      alphaMax: 0.6,
      colorMax: { r: 1, g: 0.9, b: 0.1 },
      maxColorSamples: 10,
    }
    this.distortDeg = {
      val: 0,
      current: 0,
      max: 0,
      delta: 0,
    }
    this.baseUniforms = {
      noiseScaleX: 1.14,
      noiseScaleY: 1.14,
      gain: 0.7,
      magnitude: 1.14,
    }
    this.initThree = null
    this.fire = null
    this.audioAnalyze = null
    this.smoothRms = 0
    this.lastMicVolumeEmit = 0
    this.micRequestId = 0
    this.animationFrame = null
    this.deviceChangeTarget = null
    this.fireSound = null
  },
  beforeMount() {
    window.console.log('artwork')
    this.width = window.innerWidth

    this.fireSound = new Audio('./bonfire.mp3')
    this.fireSound.loop = true
    this.fireSound.volume = 0.7
  },
  mounted() {
    this.weather = this.getValues()
    this.init()
    this.loop()
    this.setFireSound(this.soundToggle)

    if (
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.addEventListener === 'function'
    ) {
      this.deviceChangeTarget = navigator.mediaDevices
      this.deviceChangeTarget.addEventListener(
        'devicechange',
        this.handleDeviceChange
      )
    }
  },
  beforeDestroy() {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame)
    }
    if (
      this.deviceChangeTarget &&
      typeof this.deviceChangeTarget.removeEventListener === 'function'
    ) {
      this.deviceChangeTarget.removeEventListener(
        'devicechange',
        this.handleDeviceChange
      )
    }
    this.micRequestId += 1
    this.disposeAudioAnalyze()
    if (this.fire && typeof this.fire.dispose === 'function') {
      this.fire.dispose()
    }
    if (this.fireSound) {
      this.fireSound.pause()
    }
  },
  methods: {
    ...mapGetters('weather', ['getValues']),

    init() {
      this.uniforms.noiseScale = new this.$THREE.Vector4(0.9, 1.6, 1, 0.4)
      this.setDefaultVal()

      this.distortDeg.max = Math.min(
        45,
        Math.max(
          -45,
          -8 *
            Math.sin((this.weather.windDeg * Math.PI) / 180) *
            this.weather.windSpeed
        )
      )

      this.initThree = new Common(this.$refs.canvas)
      this.fire = new Fire(this.uniforms, this.minWidth)
      this.initThree.addScene(this.fire)
    },

    loop() {
      this.applyWind()
      this.uniforms.windTilt = -this.distortDeg.current / 45
      const rms = this.micToggle ? getRms(this.audioAnalyze) : 0
      const smoothing = rms > this.smoothRms ? 0.25 : 0.0005
      this.smoothRms = this.smoothRms * (1 - smoothing) + rms * smoothing
      this.updateAudioResponse(this.smoothRms)
      const now = Date.now()
      if (now - this.lastMicVolumeEmit >= 100) {
        this.lastMicVolumeEmit = now
        this.$emit('mic-volume', this.smoothRms)
      }
      this.fire.update(this.initThree.clock, this.uniforms)
      this.initThree.render()
      this.animationFrame = requestAnimationFrame(this.loop)
    },

    setDefaultVal() {
      const rain = this.weather.rain >= 2 ? this.weather.rain : 0
      this.baseUniforms.noiseScaleX = 1.14 - rain * 0.04
      this.baseUniforms.noiseScaleY = 1.14 - rain * 0.04
      this.baseUniforms.gain = 0.7 + rain * 0.025
      this.updateAudioResponse(this.smoothRms)
    },

    updateAudioResponse(rms) {
      if (!this.uniforms.noiseScale) {
        return
      }

      const intensity = Math.max(0, Math.min(1, (rms - 0.0005) / 0.001))
      this.uniforms.gain = this.baseUniforms.gain
      this.uniforms.noiseScale.x = this.baseUniforms.noiseScaleX
      this.uniforms.noiseScale.y = this.baseUniforms.noiseScaleY
      this.uniforms.magnitude = this.baseUniforms.magnitude
      this.uniforms.flameScale = this.micToggle
        ? 0.65 + intensity * 0.65
        : 1
      this.uniforms.fireStrength = this.micToggle
        ? 0.4 + intensity * 0.6
        : 1
      this.fireSound.volume = 0.15 + intensity * 0.85
    },

    async setAudioData() {
      const requestId = ++this.micRequestId
      this.disposeAudioAnalyze()
      const audioData = await AudioAnalyze()
      if (requestId !== this.micRequestId) {
        this.disposeAudioAnalyze(audioData)
        return
      }
      if (!audioData) {
        this.$emit('micAccess', false)
        this.$emit('update:micToggle', false)
        return
      }

      this.audioAnalyze = audioData
      this.setAudioTracksEnabled(this.micToggle)
      this.$emit('micAccess', true)
    },

    async enableMicrophone() {
      if (!this.audioAnalyze) {
        await this.setAudioData()
        return
      }

      try {
        if (this.audioAnalyze.audioContext.state === 'suspended') {
          await this.audioAnalyze.audioContext.resume()
        }
        this.setAudioTracksEnabled(true)
      } catch (error) {
        window.console.warn('Unable to resume microphone AudioContext', error)
        this.disposeAudioAnalyze()
        this.$emit('micAccess', false)
        this.$emit('update:micToggle', false)
      }
    },

    disableMicrophone() {
      this.micRequestId += 1
      this.setAudioTracksEnabled(false)
      this.smoothRms = 0
      this.updateAudioResponse(0)
    },

    setAudioTracksEnabled(enabled) {
      if (!this.audioAnalyze) {
        return
      }
      this.audioAnalyze.stream
        .getAudioTracks()
        .forEach((track) => (track.enabled = enabled))
    },

    disposeAudioAnalyze(audioData = this.audioAnalyze) {
      if (!audioData) {
        return
      }

      audioData.stream.getTracks().forEach((track) => track.stop())
      if (audioData.audioContext.state !== 'closed') {
        audioData.audioContext.close().catch((error) => {
          window.console.warn('Unable to close AudioContext', error)
        })
      }
      if (audioData === this.audioAnalyze) {
        this.audioAnalyze = null
      }
    },

    handleDeviceChange() {
      if (this.micToggle) {
        this.setAudioData()
      }
    },

    setFireSound(enabled) {
      if (!this.fireSound) {
        return
      }
      if (!enabled) {
        this.fireSound.pause()
        return
      }

      try {
        const playPromise = this.fireSound.play()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((error) => {
            window.console.warn('Unable to play fire audio', error)
          })
        }
      } catch (error) {
        window.console.warn('Unable to play fire audio', error)
      }
    },

    applyWind() {
      if (this.distortDeg.delta === 0) {
        const num = Math.round(Math.random() * (400 - 1 + 1) + 1)
        if (num === 1 && this.distortDeg.val < this.distortDeg.max / 2) {
          this.distortDeg.delta = 0.1
        } else if (num === 1) {
          this.distortDeg.delta = -0.1
        }
      } else {
        const deg = this.distortDeg.val + this.distortDeg.delta
        if (
          (this.distortDeg.max < 0 && (deg < this.distortDeg.max || deg > 0)) ||
          (this.distortDeg.max > 0 && (deg > this.distortDeg.max || deg < 0))
        ) {
          this.distortDeg.delta = 0
        } else {
          if (this.distortDeg.current !== Math.round(deg)) {
            this.distortDeg.current = Math.round(deg)
            this.$emit('distortDeg', -this.distortDeg.current)
          }
          this.distortDeg.val = deg
        }
      }
    },
  },
}
</script>

<style lang="scss" scoped>
.artwork {
  width: 100vw;
  height: 100vh;
  transition: all 0.4s;
  &__canvas {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 100vw;
    height: auto;
    transform: translate(-50%, -50%);
    opacity: 0.95;
  }
}

@media (max-width: 767px) {
  .artwork__canvas {
    width: 80vw;
    top: 55%;
  }
}
</style>
