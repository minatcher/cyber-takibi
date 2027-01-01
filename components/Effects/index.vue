<template>
  <section
    class="rain"
    :style="{
      transform: `skewX(${distortAngle}deg)`,
      maxWidth: width + resizeRange + 'px',
      minWidth: width - resizeRange + 'px',
    }"
  >
    <div ref="front" class="front_row"></div>
    <div ref="back" class="back_row"></div>
  </section>
</template>

<script>
import { mapGetters } from 'vuex'
import Rain from './Rain'
export default {
  name: 'EffectsIndex',
  props: {
    soundToggle: {
      type: Boolean,
      default: false,
    },
    distortAngle: {
      type: Number,
      default: 0,
    },
  },
  data() {
    return {
      width: undefined,
      minWidth: 600,
      resizeRange: 250,
      windSound: null,
      maxWindVolume: 1.0,
      rainSound: null,
      weather: null,
    }
  },
  watch: {
    distortAngle() {
      this.updateWindSound()
    },
    soundToggle() {
      this.updateSoundPlayback()
    },
  },
  created() {
    this.rainEffect = null
  },
  beforeMount() {
    this.width = window.innerWidth
    window.console.log('effect')
  },
  mounted() {
    this.weather = this.getValues()

    this.windSound = new Audio('./wind.mp3')
    this.windSound.loop = true
    this.maxWindVolume = Math.min(this.weather.windSpeed * 0.1, 1.0)

    if (this.weather.rain > 1) {
      this.rainEffect = new Rain(
        this.weather.rain,
        this.$refs.front,
        this.$refs.back
      )
      this.rainSound = new Audio('./rain.mp3')
      this.rainSound.loop = true
      this.rainSound.volume = Math.min(this.weather.rain * 0.05, 0.5)
    }
    this.updateSoundPlayback()
  },
  beforeDestroy() {
    if (this.windSound) {
      this.windSound.pause()
    }
    if (this.rainSound) {
      this.rainSound.pause()
    }
  },
  methods: {
    ...mapGetters('weather', ['getValues']),

    updateSoundPlayback() {
      this.updateWindSound()
      this.updateRainSound()
    },

    updateWindSound() {
      if (!this.windSound) {
        return
      }
      if (this.distortAngle !== 0 && this.soundToggle) {
        this.windSound.volume =
          this.maxWindVolume * Math.min(Math.abs(this.distortAngle) / 45, 1)
        if (this.windSound.paused) {
          this.playSound(this.windSound, 'wind')
        }
      } else {
        this.windSound.pause()
        this.windSound.currentTime = 0
      }
    },

    updateRainSound() {
      if (!this.rainSound) {
        return
      }
      if (this.soundToggle) {
        this.playSound(this.rainSound, 'rain')
      } else {
        this.rainSound.pause()
      }
    },

    playSound(sound, name) {
      try {
        const playPromise = sound.play()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((error) => {
            window.console.warn(`Unable to play ${name} audio`, error)
          })
        }
      } catch (error) {
        window.console.warn(`Unable to play ${name} audio`, error)
      }
    },
  },
}
</script>

<style lang="scss" scoped></style>
