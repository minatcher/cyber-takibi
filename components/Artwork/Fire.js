import * as THREE from 'three'
import _vertexShader from './fireshader.vert'
import _fragmentShader from './fireshader.frag'

const EMBER_COUNT = 88

function createRadialTexture(size, stops) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  )

  stops.forEach((stop) => gradient.addColorStop(stop.offset, stop.color))
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

export default class Fire {
  constructor(args, minWidth) {
    this.group = new THREE.Group()
    this.mesh = null
    this.baseMeshScale = new THREE.Vector3(1, 1, 1)
    this.baseMeshPosition = new THREE.Vector3(0, 0, 0)
    this._worldScale = new THREE.Vector3()
    this._lastElapsed = 0
    this._geometries = []
    this._materials = []
    this._textures = []
    this._disposed = false
    this.init(args, minWidth)
  }

  init(args, minWidth) {
    const _defines = {
      ITERATIONS: '20',
      OCTIVES: '3',
    }

    const loader = new THREE.TextureLoader()
    loader.crossOrigin = ''
    const _uniforms = {
      fireTex: {
        type: 't',
        value: loader.load(require('@/assets/images/Fire.png')),
      },
      color: { type: 'c', value: new THREE.Color(0xeeeeee) },
      time: { type: 'f', value: 0.0 },
      seed: { type: 'f', value: Math.random() * 19.19 },
      invModelMatrix: { type: 'm4', value: new THREE.Matrix4() },
      scale: { type: 'v3', value: new THREE.Vector3(1, 1, 1) },

      noiseScale: { type: 'v4', value: new THREE.Vector4(1, 2, 1, 0.4) },
      magnitude: { type: 'f', value: 1.3 },
      lacunarity: { type: 'f', value: 2.0 },
      gain: { type: 'f', value: 0.5 },
      uWindTilt: { type: 'f', value: 0.0 },
      uFireStrength: {
        type: 'f',
        value: args.fireStrength === undefined ? 1.0 : args.fireStrength,
      },
      uAlphaMax: {
        type: 'f',
        value:
          args.alphaMax === undefined
            ? 1.0
            : Math.max(0, Math.min(1, args.alphaMax)),
      },
      uColorMax: {
        type: 'v3',
        value: new THREE.Vector3(
          args.colorMax && args.colorMax.r !== undefined
            ? Math.max(0, Math.min(1, args.colorMax.r))
            : 1,
          args.colorMax && args.colorMax.g !== undefined
            ? Math.max(0, Math.min(1, args.colorMax.g))
            : 1,
          args.colorMax && args.colorMax.b !== undefined
            ? Math.max(0, Math.min(1, args.colorMax.b))
            : 1
        ),
      },
      uMaxColorSamples: {
        type: 'f',
        value:
          args.maxColorSamples === undefined
            ? 10
            : Math.floor(Math.max(0, Math.min(20, args.maxColorSamples))),
      },
    }

    const fireMaterial = new THREE.ShaderMaterial({
      defines: _defines,
      uniforms: _uniforms,
      vertexShader: _vertexShader,
      fragmentShader: _fragmentShader,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      depthTest: false,
    })
    this._materials.push(fireMaterial)

    const fireTex = _uniforms.fireTex.value
    fireTex.magFilter = fireTex.minFilter = THREE.LinearFilter
    fireTex.wrapS = fireTex.wrapT = THREE.ClampToEdgeWrapping
    this._textures.push(fireTex)
    fireMaterial.uniforms.noiseScale.value = args.noiseScale
    fireMaterial.uniforms.magnitude.value = args.magnitude
    fireMaterial.uniforms.gain.value = args.gain

    this.group.position.set(0, 0.15, 1.0)
    if (window.innerWidth <= minWidth) {
      const n = Math.max(0.68, window.innerWidth / minWidth)
      this.group.scale.setScalar(n)
    }

    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 1.0, 1.0),
      fireMaterial
    )
    this._geometries.push(this.mesh.geometry)
    this.mesh.position.copy(this.baseMeshPosition)
    this.mesh.scale.copy(this.baseMeshScale)
    this.mesh.renderOrder = 2
    this.group.add(this.mesh)

    this.addGroundBounce()
    this.addEmbers()
  }

  addGroundBounce() {
    const texture = createRadialTexture(256, [
      { offset: 0, color: 'rgba(255, 188, 120, 0.42)' },
      { offset: 0.28, color: 'rgba(255, 159, 96, 0.3)' },
      { offset: 0.62, color: 'rgba(235, 119, 67, 0.12)' },
      { offset: 0.88, color: 'rgba(180, 72, 42, 0.025)' },
      { offset: 1, color: 'rgba(255, 224, 120, 0)' },
    ])
    this._textures.push(texture)
    this.groundBounce = this.addMesh(
      new THREE.PlaneGeometry(2.0, 0.85),
      this.createMaterial({
        color: 0xffffff,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        map: texture,
      }),
      0
    )
    this.groundBounce.rotation.x = -Math.PI * 0.46
    this.groundBounce.position.set(0, -0.49, -0.12)
    this._groundBounceBasePosition = this.groundBounce.position.clone()
  }

  addEmbers() {
    const positions = new Float32Array(EMBER_COUNT * 3)
    const colors = new Float32Array(EMBER_COUNT * 3)
    this.embers = {
      life: new Float32Array(EMBER_COUNT),
      maxLife: new Float32Array(EMBER_COUNT),
      baseSpeed: new Float32Array(EMBER_COUNT),
      phase: new Float32Array(EMBER_COUNT),
      initialPosition: new Float32Array(EMBER_COUNT * 3),
      velocity: new Float32Array(EMBER_COUNT * 3),
      positions,
      colors,
      enabledAmount: new Float32Array(EMBER_COUNT),
    }

    for (let i = 0; i < EMBER_COUNT; i += 1) {
      this.embers.phase[i] = Math.random() * Math.PI * 2
      this.embers.enabledAmount[i] = Math.random()
      this.respawnEmber(i, true)
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8)
    this._geometries.push(geometry)

    const texture = createRadialTexture(64, [
      { offset: 0, color: 'rgba(255, 255, 255, 1)' },
      { offset: 0.22, color: 'rgba(255, 220, 150, 0.9)' },
      { offset: 1, color: 'rgba(255, 100, 20, 0)' },
    ])
    this._textures.push(texture)
    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      map: texture,
      size: 0.01,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    })
    this._materials.push(material)
    this.emberPoints = new THREE.Points(geometry, material)
    this.emberPoints.renderOrder = 4
    this.group.add(this.emberPoints)
  }

  createMaterial(options) {
    const material = new THREE.MeshBasicMaterial({
      color: options.color,
      map: options.map,
      opacity: options.opacity,
      blending: options.blending || THREE.NormalBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    })
    this._materials.push(material)
    return material
  }

  addMesh(geometry, material, renderOrder) {
    this._geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.renderOrder = renderOrder
    this.group.add(mesh)
    return mesh
  }

  respawnEmber(index, initialize = false) {
    const i = index * 3
    const ember = this.embers
    ember.initialPosition[i] = (Math.random() - 0.5) * 0.56
    ember.initialPosition[i + 1] = -0.42 + Math.random() * 0.22
    ember.initialPosition[i + 2] = (Math.random() - 0.5) * 0.24
    ember.baseSpeed[index] = 0.35 + Math.random() * 0.5
    ember.velocity[i] = (Math.random() - 0.5) * 0.09
    ember.velocity[i + 1] = 0.38 + ember.baseSpeed[index] * 0.38
    ember.velocity[i + 2] = (Math.random() - 0.5) * 0.04
    ember.maxLife[index] = 1.2 + Math.random() * 1.4
    ember.life[index] = initialize
      ? Math.random() * ember.maxLife[index]
      : 0
  }

  update(clock, args) {
    const elapsed =
      clock !== undefined ? clock.getElapsedTime() : this._lastElapsed
    const dt = Math.min(0.05, Math.max(0, elapsed - this._lastElapsed))
    this._lastElapsed = elapsed

    if (args && args.flameScale !== undefined) {
      this.mesh.scale.copy(this.baseMeshScale).multiplyScalar(args.flameScale)
      this.mesh.position.copy(this.baseMeshPosition)
      this.mesh.position.y +=
        (this.mesh.scale.y - this.baseMeshScale.y) / 2
    }

    this.group.updateMatrixWorld(true)
    const uniforms = this.mesh.material.uniforms
    uniforms.invModelMatrix.value
      .copy(this.mesh.matrixWorld)
      .invert()
    uniforms.scale.value.copy(this.mesh.getWorldScale(this._worldScale))
    uniforms.time.value = elapsed

    if (args !== undefined) {
      uniforms.magnitude.value = args.magnitude
      uniforms.gain.value = args.gain
      uniforms.noiseScale.value = args.noiseScale
      if (args.windTilt !== undefined) {
        uniforms.uWindTilt.value = args.windTilt
      }
      if (args.fireStrength !== undefined) {
        uniforms.uFireStrength.value = args.fireStrength
      }
      if (args.alphaMax !== undefined) {
        uniforms.uAlphaMax.value = Math.max(0, Math.min(1, args.alphaMax))
      }
      if (args.colorMax !== undefined) {
        uniforms.uColorMax.value.set(
          Math.max(0, Math.min(1, args.colorMax.r)),
          Math.max(0, Math.min(1, args.colorMax.g)),
          Math.max(0, Math.min(1, args.colorMax.b))
        )
      }
      if (args.maxColorSamples !== undefined) {
        uniforms.uMaxColorSamples.value = Math.floor(
          Math.max(0, Math.min(20, args.maxColorSamples))
        )
      }
    }

    const strength =
      args && args.fireStrength !== undefined ? args.fireStrength : 1.0
    const intensity = THREE.MathUtils.clamp(
      args && args.intensity !== undefined ? args.intensity : strength,
      0,
      1
    )
    const sparkBoost = Math.max(
      0,
      args && args.sparkBoost !== undefined ? args.sparkBoost : 1.0
    )
    const windTilt =
      args && args.windTilt !== undefined
        ? args.windTilt
        : uniforms.uWindTilt.value
    const flicker =
      0.72 +
      Math.sin(elapsed * 3.1) * 0.12 +
      Math.sin(elapsed * 7.7 + 1.4) * 0.08

    this.groundBounce.material.opacity = THREE.MathUtils.clamp(
      0.16 + intensity * (0.24 + flicker * 0.22),
      0.16,
      0.62
    )
    const bounceScale = 1 + Math.sin(elapsed * 2.3) * 0.025
    this.groundBounce.scale.set(bounceScale, bounceScale, 1)
    this.groundBounce.position.x =
      this._groundBounceBasePosition.x + windTilt * 0.22

    this.updateEmbers(dt, intensity, sparkBoost, windTilt, elapsed)
  }

  updateEmbers(dt, intensity, sparkBoost, windTilt, elapsed) {
    const ember = this.embers
    const activity = THREE.MathUtils.clamp((intensity - 0.15) / 0.85, 0, 1)
    const color = new THREE.Color()
    const upwardSpeed = 0.55 + intensity * 0.7

    for (let index = 0; index < EMBER_COUNT; index += 1) {
      ember.life[index] += dt
      const i = index * 3
      if (
        ember.life[index] >= ember.maxLife[index] ||
        ember.positions[i + 1] > 1.0
      ) {
        this.respawnEmber(index)
      }

      const lifeRatio = ember.life[index] / ember.maxLife[index]
      const age = ember.life[index] * upwardSpeed * sparkBoost
      const height = age * ember.velocity[i + 1]
      const sway = Math.sin(elapsed * 3.7 + ember.phase[index] + age * 2) * 0.07
      const windDrift =
        windTilt * Math.pow(Math.min(height, 1), 1.6) * 0.7

      ember.positions[i] =
        ember.initialPosition[i] +
        ember.velocity[i] * age +
        sway +
        windDrift
      ember.positions[i + 1] = ember.initialPosition[i + 1] + height
      ember.positions[i + 2] =
        ember.initialPosition[i + 2] + ember.velocity[i + 2] * age

      const fade = Math.pow(Math.max(0, 1 - lifeRatio), 0.7)
      const activation = THREE.MathUtils.smoothstep(
        activity - ember.enabledAmount[index],
        0,
        0.35
      )
      if (lifeRatio < 0.32) {
        color.setRGB(1, 0.84 - lifeRatio * 0.3, 0.5 - lifeRatio * 0.8)
      } else if (lifeRatio < 0.72) {
        const amount = (lifeRatio - 0.32) / 0.4
        color.setRGB(1, 0.57 - amount * 0.28, 0.12 - amount * 0.04)
      } else {
        const amount = (lifeRatio - 0.72) / 0.28
        color.setRGB(0.8 - amount * 0.3, 0.17 - amount * 0.06, 0.04)
      }

      const groundClearance = THREE.MathUtils.smoothstep(
        ember.positions[i + 1],
        -0.22,
        -0.08
      )
      const brightness = fade * activation * groundClearance
      ember.colors[i] = color.r * brightness
      ember.colors[i + 1] = color.g * brightness
      ember.colors[i + 2] = color.b * brightness
    }

    this.emberPoints.geometry.attributes.position.needsUpdate = true
    this.emberPoints.geometry.attributes.color.needsUpdate = true
  }

  dispose() {
    if (this._disposed) {
      return
    }
    this._disposed = true
    this._geometries.forEach((geometry) => geometry.dispose())
    this._materials.forEach((material) => material.dispose())
    this._textures.forEach((texture) => texture.dispose())
    this.group.clear()
  }
}
