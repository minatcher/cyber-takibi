export default class Snow {
  constructor(canvas, snowfall, windDirection) {
    this.canvas = canvas
    this.context = canvas.getContext('2d')
    this.flakes = []
    this.running = false
    this.animate = this.animate.bind(this)
    this.resize = this.resize.bind(this)
    this.setWeather(snowfall, windDirection)
    window.addEventListener('resize', this.resize)
  }

  setWeather(snowfall, windDirection) {
    this.intensity = Math.min(Math.max(snowfall, 0) / 2, 1)
    const angle = (windDirection * Math.PI) / 180
    this.windX = -Math.sin(angle)
    this.windY = Math.cos(angle)
    this.resize()
  }

  resize() {
    this.canvas.width = window.innerWidth
    this.canvas.height = window.innerHeight
    const baseFlakeCount = Math.min(
      180,
      Math.max(70, Math.round((this.canvas.width * this.canvas.height) / 12000))
    )
    const flakeCount = Math.round(baseFlakeCount * (0.5 + this.intensity * 1.5))

    while (this.flakes.length < flakeCount) {
      this.flakes.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        radius: Math.random() * 2 + 1,
        speed: Math.random() * 1.5 + 0.6,
        drift: Math.random() * 0.8 - 0.4,
        phase: Math.random() * Math.PI * 2,
        opacity: Math.random() * 0.4 + 0.4,
      })
    }
    this.flakes.length = flakeCount
  }

  run() {
    if (!this.running) {
      this.running = true
      this.frame = requestAnimationFrame(this.animate)
    }
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
    window.removeEventListener('resize', this.resize)
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  animate() {
    if (!this.running) return

    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const windStrength = 0.3 + this.intensity * 0.7
    const speedMultiplier = 0.75 + this.intensity * 0.75
    const radiusMultiplier = 0.8 + this.intensity * 0.5
    this.flakes.forEach((flake) => {
      flake.x +=
        flake.drift +
        this.windX * windStrength +
        Math.sin(flake.y / 35 + flake.phase) * 0.35
      flake.y += flake.speed * speedMultiplier + this.windY * 0.4
      const radius = flake.radius * radiusMultiplier

      if (flake.y - radius > this.canvas.height) {
        flake.y = -radius
        flake.x = Math.random() * this.canvas.width
      }
      if (flake.x - radius > this.canvas.width) {
        flake.x = -radius
      } else if (flake.x + radius < 0) {
        flake.x = this.canvas.width + radius
      }

      this.context.beginPath()
      this.context.arc(flake.x, flake.y, radius, 0, Math.PI * 2)
      this.context.fillStyle = `rgba(255, 255, 255, ${flake.opacity})`
      this.context.fill()
    })

    this.frame = requestAnimationFrame(this.animate)
  }
}
