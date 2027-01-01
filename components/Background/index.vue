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
  </section>
</template>

<script>
import { mapGetters } from 'vuex'
import Sky from './Sky'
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
    // this.sky.runDemo(0.06)
  },
  methods: {
    ...mapGetters('weather', ['getValues']),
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
</style>
