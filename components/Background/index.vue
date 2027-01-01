<template>
  <section class="background">
    <img
      v-if="!backgroundImageFailed"
      id="bg_img"
      :src="backgroundImage"
      :style="{
        filter: brightness,
        maxWidth: width + resizeRange + 'px',
        minWidth: width - resizeRange + 'px',
      }"
      @error="backgroundImageFailed = true"
    />
    <canvas ref="cnv" class="sky"></canvas>
    <canvas ref="snowCanvas" class="snow"></canvas>
  </section>
</template>

<script>
import { mapGetters } from 'vuex'
import Sky from './Sky'
import Snow from './Snow'
export default {
  name: 'BackgroundIndex',
  data() {
    return {
      width: undefined,
      minWidth: 600,
      resizeRange: 250,
      brightness: 'brightness(80%)',
      backgroundImageFailed: false,
    }
  },
  computed: {
    backgroundImage() {
      return this.getValues().temp <= 4
        ? require('@/assets/images/takibi-background_winter.jpeg')
        : require('@/assets/images/takibi-background_fall2.jpeg')
    },
    isSnowing() {
      const weatherText = this.getValues().text
      return (
        typeof weatherText === 'string' &&
        weatherText.toLowerCase().includes('snow')
      )
    },
    snowSettings() {
      const weather = this.getValues()
      return {
        amount: weather.snow,
        windDirection: weather.windDeg,
      }
    },
  },
  watch: {
    isSnowing(isSnowing) {
      if (isSnowing) this.startSnow()
      else this.stopSnow()
    },
    snowSettings(settings) {
      if (this.snow)
        this.snow.setWeather(settings.amount, settings.windDirection)
    },
  },
  beforeMount() {
    window.console.log('background')
    this.width = window.innerWidth
  },
  mounted() {
    this.weather = this.getValues()
    window.console.log(this.weather)
    if (this.weather.clouds > 50)
      this.brightness = `brightness(${130 - this.weather.clouds}%)`

    this.sky = new Sky(this.$refs.cnv, this.weather)
    this.sky.run()
    if (this.isSnowing) this.startSnow()
    // this.sky.runDemo(0.06)
  },
  beforeDestroy() {
    this.stopSnow()
  },
  methods: {
    ...mapGetters('weather', ['getValues']),
    startSnow() {
      if (!this.snow) {
        this.snow = new Snow(
          this.$refs.snowCanvas,
          this.snowSettings.amount,
          this.snowSettings.windDirection
        )
        this.snow.run()
      }
    },
    stopSnow() {
      if (this.snow) {
        this.snow.stop()
        this.snow = null
      }
    },
  },
}
</script>

<style lang="scss" scoped>
.background {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, #17202a, #3a2d3a);
}
#bg_img {
  position: absolute;
  width: 100%;
  height: 100%;
  left: 50%;
  object-fit: fill;
  transform: translateX(-50%);
  user-select: none;
  background: #17202a;
}
.sky {
  display: block;
  position: absolute;
  width: 100%;
  height: 100%;
  mix-blend-mode: multiply;
}
.snow {
  display: block;
  position: absolute;
  z-index: 1;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
