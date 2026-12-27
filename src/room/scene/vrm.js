import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'

const SPOTS = [
  [0.35, 0.85],
  [-1.2, 0.6],
  [0.1, -1.4],
  [1.0, 0.1],
  [0.2, 1.55],
  [-0.9, -0.7],
]

/**
 * A VRM avatar in the room: an anime model with MToon cel shading, spring-bone
 * hair and expressions, instead of a character made from shapes. The file is
 * read in the browser and never sent anywhere, like a character file. The
 * room's modes are acted out on its humanoid bones.
 */
export async function loadVRM(buffer) {
  const loader = new GLTFLoader()
  loader.register((parser) => new VRMLoaderPlugin(parser))
  const gltf = await loader.parseAsync(buffer, '')
  const vrm = gltf.userData.vrm
  if (!vrm) throw new Error('That file has no VRM avatar in it.')
  VRMUtils.removeUnnecessaryVertices(gltf.scene)
  VRMUtils.combineSkeletons(gltf.scene)
  VRMUtils.rotateVRM0(vrm)
  vrm.scene.traverse((thing) => {
    if (thing.isMesh) {
      thing.castShadow = true
      thing.receiveShadow = true
      thing.frustumCulled = false
      // The room's warm light turns silver-grey hair and tails blonde; a
      // cool tint on those materials keeps them silver.
      const materials = Array.isArray(thing.material)
        ? thing.material
        : [thing.material]
      for (const material of materials) {
        if (/hair|tail/i.test(material.name ?? '') && material.color) {
          material.color.setRGB(0.86, 0.92, 1.06)
        }
      }
    }
  })

  // The room's residents are about 1.25 tall; a VRM is made in metres.
  const box = new THREE.Box3().setFromObject(vrm.scene)
  const height = box.max.y - box.min.y
  const scale = height > 0 ? 1.25 / height : 1
  const group = new THREE.Group()
  vrm.scene.scale.setScalar(scale)
  vrm.scene.position.y = -box.min.y * scale
  group.add(vrm.scene)

  // A book for reading and a laptop for working, held at lap height.
  const prop = (build) => {
    const thing = new THREE.Group()
    build(thing)
    thing.position.set(0, 0.3, 0.3)
    thing.rotation.x = -0.45
    thing.visible = false
    group.add(thing)
    return thing
  }
  const slab = (w, h, d, colour, x = 0, y = 0, z = 0, rz = 0) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8 }),
    )
    mesh.position.set(x, y, z)
    mesh.rotation.z = rz
    mesh.castShadow = true
    return mesh
  }
  const book = prop((thing) => {
    thing.add(slab(0.17, 0.012, 0.24, '#f3ead8', -0.082, 0, 0, 0.16))
    thing.add(slab(0.17, 0.012, 0.24, '#f3ead8', 0.082, 0, 0, -0.16))
    thing.add(slab(0.36, 0.008, 0.26, '#5b3a8c', 0, -0.012, 0))
  })
  const laptop = prop((thing) => {
    thing.add(slab(0.34, 0.015, 0.24, '#2c2c34'))
    const screen = slab(0.34, 0.23, 0.012, '#2c2c34', 0, 0.1, -0.13)
    screen.rotation.x = -0.35
    const glow = slab(0.31, 0.2, 0.004, '#bcd6ff', 0, 0.1, -0.122)
    glow.rotation.x = -0.35
    thing.add(screen, glow)
  })

  const bone = (name) => vrm.humanoid?.getNormalizedBoneNode(name)
  const NAMES = [
    'hips',
    'spine',
    'chest',
    'neck',
    'head',
    'leftUpperArm',
    'rightUpperArm',
    'leftLowerArm',
    'rightLowerArm',
    'leftUpperLeg',
    'rightUpperLeg',
    'leftLowerLeg',
    'rightLowerLeg',
  ]
  const rest = new Map(NAMES.map((name) => [name, bone(name)?.rotation.clone()]))
  const pose = new Map(NAMES.map((name) => [name, new THREE.Euler()]))
  let mode = 'idle'
  let since = 0
  let blinkAt = 2 + Math.random() * 3
  let spot = 0
  let heading = 0.35
  let lift = 0
  let lie = 0
  let home = null

  const turn = (from, to, most) => {
    let d = (to - from) % (Math.PI * 2)
    if (d > Math.PI) d -= Math.PI * 2
    if (d < -Math.PI) d += Math.PI * 2
    return from + Math.max(-most, Math.min(most, d))
  }

  return {
    group,
    name: vrm.meta?.name || 'VRM avatar',
    setMode(next, t = 0) {
      if (next === mode) return
      mode = next
      since = t
      if (mode === 'sleep') home = { x: group.position.x, z: group.position.z, heading }
      if (mode === 'walk')
        spot = (spot + 1 + Math.floor(Math.random() * (SPOTS.length - 1))) % SPOTS.length
    },
    get mode() {
      return mode
    },
    update(dt, t) {
      const age = t - since
      const want = new Map(NAMES.map((name) => [name, new THREE.Euler()]))
      const set = (name, x = 0, y = 0, z = 0) => want.set(name, new THREE.Euler(x, y, z))
      // Arms hang by the sides instead of the T-pose a model is made in.
      set('leftUpperArm', 0, 0, -1.25)
      set('rightUpperArm', 0, 0, 1.25)
      set('leftLowerArm', 0, 0, -0.12)
      set('rightLowerArm', 0, 0, 0.12)
      let wantLift = 0
      let wantLie = 0
      let moving = 0
      let curl = 0.38 // relaxed fingers, not stiff T-pose paddles
      let wrist = [0, 0] // [left, right] wrist flap, radians

      if (mode === 'sleep') home = { x: group.position.x, z: group.position.z, heading }
      if (mode === 'walk') {
        const [x, z] = SPOTS[spot]
        const dx = x - group.position.x
        const dz = z - group.position.z
        const left = Math.hypot(dx, dz)
        heading = turn(heading, Math.atan2(dx, dz), dt * 3.5)
        if (left > 0.05) {
          const step = Math.min(left, dt * 0.5)
          group.position.x += Math.sin(heading) * step
          group.position.z += Math.cos(heading) * step
          moving = 1
        } else {
          spot = (spot + 1 + Math.floor(Math.random() * (SPOTS.length - 1))) % SPOTS.length
        }
        const swing = Math.sin(t * 7) * 0.55 * moving
        set('leftUpperLeg', swing)
        set('rightUpperLeg', -swing)
        set('leftLowerLeg', Math.max(0, -Math.sin(t * 7)) * 0.7 * moving)
        set('rightLowerLeg', Math.max(0, Math.sin(t * 7)) * 0.7 * moving)
        set('leftUpperArm', 0, -swing * 0.7, -1.25)
        set('rightUpperArm', 0, -swing * 0.7, 1.25)
        wantLift = Math.abs(Math.sin(t * 7)) * 0.02 * moving
      } else if (mode === 'wave') {
        curl = 0.06 // open hand
        wrist = [0, Math.sin(t * 9) * 0.55]
        set('rightUpperArm', 0, 0, -1.05 + Math.sin(t * 9) * 0.1)
        set('rightLowerArm', 0, 0, -0.5 + Math.sin(t * 9) * 0.6)
        set('head', 0, Math.sin(t * 0.6) * 0.1, 0.06)
      } else if (mode === 'dance') {
        const beat = (t * 112) / 60
        const bounce = Math.abs(Math.sin(beat * Math.PI))
        wantLift = bounce * 0.05 - 0.02
        const sway = Math.sin(beat * Math.PI)
        set('hips', 0, sway * 0.35, sway * 0.1)
        set('chest', 0, -sway * 0.2, 0)
        set('head', Math.sin(beat * Math.PI * 2) * 0.08, sway * 0.25, sway * 0.12)
        // Arms alternate, elbows always bent: a groove, not a jumping jack.
        set('leftUpperArm', 0, 0, 0.95 + sway * 0.55)
        set('rightUpperArm', 0, 0, -0.95 + sway * 0.55)
        set('leftLowerArm', 0, 0, 0.75 + Math.cos(beat * Math.PI) * 0.35)
        set('rightLowerArm', 0, 0, -0.75 + Math.cos(beat * Math.PI) * 0.35)
        set('leftUpperLeg', sway * 0.3)
        set('rightUpperLeg', -sway * 0.3)
        set('leftLowerLeg', 0.25 + bounce * 0.3)
        set('rightLowerLeg', 0.25 + bounce * 0.3)
        heading += dt * Math.sin(beat * Math.PI) * 1.2
        wrist = [Math.sin(beat * Math.PI * 2 - 0.7) * 0.4, Math.sin(beat * Math.PI * 2 - 0.7) * 0.4]
      } else if (mode === 'stretch') {
        const lean = Math.sin(Math.min(1, age / 2.5) * Math.PI)
        set('leftUpperArm', 0, 0, 1.45)
        set('rightUpperArm', 0, 0, -1.45)
        set('spine', -0.12 * lean, 0, Math.sin(t * 0.9) * 0.14 * lean)
        set('head', -0.25 * lean)
        wantLift = 0.03 * lean
      } else if (mode === 'spin') {
        heading += dt * 5.5
        set('leftUpperArm', 0, 0, -0.25)
        set('rightUpperArm', 0, 0, 0.25)
        set('head', -0.12)
        wantLift = 0.02
      } else if (mode === 'read' || mode === 'work') {
        curl = mode === 'work' ? 0.45 + Math.sin(t * 11) * 0.12 : 0.55
        // Sitting on the rug with a book, or a laptop that is not there yet.
        wantLift = -0.52
        set('leftUpperLeg', -1.45, 0.25, 0)
        set('rightUpperLeg', -1.45, -0.25, 0)
        set('leftLowerLeg', 1.9)
        set('rightLowerLeg', 1.9)
        set('head', 0.42, mode === 'read' ? Math.sin(t * 0.4) * 0.08 : 0)
        set('spine', 0.14)
        const type = mode === 'work' ? Math.sin(t * 11) * 0.06 : 0
        set('leftUpperArm', 0, -0.6 + type, -0.4)
        set('rightUpperArm', 0, 0.6 + type, 0.4)
        set('leftLowerArm', 0, -0.95, -0.2)
        set('rightLowerArm', 0, 0.95, 0.2)
      } else if (mode === 'sleep') {
        curl = 0.25
        wantLie = 1
        set('leftUpperArm', 0, 0, -1.1)
        set('rightUpperArm', 0, 0, 1.1)
        set('head', 0, 0.25, 0)
      } else {
        // Idle: breathing, a sway, looking about.
        set('chest', Math.sin(t * 1.6) * 0.02)
        set('hips', 0, 0, Math.sin(t * 0.8) * 0.025)
        set('head', Math.sin(t * 0.45) * 0.05, Math.sin(t * 0.6) * 0.2, Math.sin(t * 0.5) * 0.03)
        set('leftUpperArm', 0, Math.sin(t * 1.6) * 0.04, -1.25)
        set('rightUpperArm', 0, -Math.sin(t * 1.6) * 0.04, 1.25)
      }

      for (const side of ['left', 'right']) {
        const sign = side === 'left' ? -1 : 1
        const flap = side === 'left' ? wrist[0] : wrist[1]
        set(side + 'Hand', flap * 0.35, flap * 0.6, sign * 0.08 + flap)
        for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
          const less = finger === 'Thumb' ? 0.55 : 1
          set(side + finger + 'Proximal', 0, 0, sign * curl * 0.8 * less)
          set(side + finger + 'Intermediate', 0, 0, sign * curl * less)
          set(side + finger + 'Distal', 0, 0, sign * curl * 0.7 * less)
        }
      }

      // Ease every bone towards where this mode wants it.
      const blend = 1 - Math.exp(-dt * 7)
      for (const name of NAMES) {
        const node = bone(name)
        if (!node || !rest.get(name)) continue
        const at = pose.get(name)
        const to = want.get(name)
        at.x += (to.x - at.x) * blend
        at.y += (to.y - at.y) * blend
        at.z += (to.z - at.z) * blend
        node.rotation.set(rest.get(name).x + at.x, rest.get(name).y + at.y, rest.get(name).z + at.z)
      }
      lift += (wantLift - lift) * blend
      lie += (wantLie - lie) * (1 - Math.exp(-dt * 2.5))
      if (home && lie > 0.001) {
        // Slide into the bed (2.46, 1.36) as she lies down, and back out on waking.
        group.position.x = home.x + (2.46 - home.x) * lie
        group.position.z = home.z + (1.55 - home.z) * lie
        group.position.y = lift + lie * 0.55
        group.rotation.set(-lie * (Math.PI / 2), home.heading * (1 - lie), 0, 'YXZ')
      } else {
        if (home) {
          group.position.x = home.x
          group.position.z = home.z
          home = null
        }
        group.position.y = lift
        group.rotation.set(0, heading, 0, 'YXZ')
      }
      book.visible = mode === 'read'
      laptop.visible = mode === 'work'

      if (t > blinkAt) blinkAt = t + 2 + Math.random() * 3.5
      const lid = mode === 'sleep' ? 0 : blinkAt - t < 0.14 ? Math.max(0, (blinkAt - t) / 0.14) : 1
      vrm.expressionManager?.setValue('blink', 1 - lid)
      vrm.expressionManager?.setValue('happy', mode === 'dance' || mode === 'wave' ? 0.7 : 0)
      vrm.update(dt)
    },
    dispose() {
      VRMUtils.deepDispose(vrm.scene)
      group.removeFromParent()
    },
  }
}
