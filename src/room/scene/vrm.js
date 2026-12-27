import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'

/**
 * A VRM avatar in the room: an anime model with MToon cel shading, spring-bone
 * hair and expressions, instead of a character made from shapes. The file is
 * read in the browser and never sent anywhere, like a character file.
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

  const bone = (name) => vrm.humanoid?.getNormalizedBoneNode(name)
  const rest = new Map()
  for (const name of ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'rightUpperArm']) {
    const node = bone(name)
    if (node) rest.set(name, node.rotation.clone())
  }
  let blinkAt = 2 + Math.random() * 3

  return {
    group,
    name: vrm.meta?.name || 'VRM avatar',
    /** Idle life: breathing, a sway, blinking, and spring bones. */
    update(dt, t) {
      const breathe = Math.sin(t * 1.6) * 0.012
      const chest = bone('chest') ?? bone('spine')
      if (chest && rest.has(chest === bone('chest') ? 'chest' : 'spine'))
        chest.rotation.x = rest.get(chest === bone('chest') ? 'chest' : 'spine').x + breathe
      const head = bone('head')
      if (head && rest.has('head')) {
        head.rotation.y = rest.get('head').y + Math.sin(t * 0.6) * 0.2
        head.rotation.z = rest.get('head').z + Math.sin(t * 0.5) * 0.03
      }
      // Arms hang by the sides instead of the T-pose a model is made in.
      for (const [name, side] of [
        ['leftUpperArm', -1],
        ['rightUpperArm', 1],
      ]) {
        const arm = bone(name)
        if (arm && rest.has(name)) arm.rotation.z = rest.get(name).z + side * (1.25 + Math.sin(t * 1.6) * 0.035)
      }
      const hips = bone('hips')
      if (hips && rest.has('hips')) hips.rotation.z = rest.get('hips').z + Math.sin(t * 0.8) * 0.025
      if (t > blinkAt) blinkAt = t + 2 + Math.random() * 3.5
      const lid = blinkAt - t < 0.14 ? Math.max(0, (blinkAt - t) / 0.14) : 1
      vrm.expressionManager?.setValue('blink', 1 - lid)
      vrm.update(dt)
    },
    dispose() {
      VRMUtils.deepDispose(vrm.scene)
      group.removeFromParent()
    },
  }
}
