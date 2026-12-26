import * as T from 'three'
import { matrix, PI } from './kit'

// Sample one reusable walk clip, phase shifted across a pool of commuters.
export function pedestrians(scene) {
  const body = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 400)
  const canopies = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 9),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    45,
  )
  scene.add(body, canopies)
  body.frustumCulled = canopies.frustumCulled = false
  const pivot = new T.Object3D(),
    mixer = new T.AnimationMixer(pivot)
  const clip = new T.AnimationClip('Stride', 1, [
    new T.NumberKeyframeTrack('.rotation[x]', [0, 0.25, 0.5, 0.75, 1], [0, 0.54, 0, -0.54, 0]),
  ])
  mixer.clipAction(clip).play()
  const palette = ['#c07142', '#26697c', '#deccaa', '#ab3450', '#415180', '#3a405b', '#ed9940']
  function piece(pool, tr, color) {
    const i = pool.count++
    pool.setMatrixAt(i, tr)
    pool.setColorAt(i, new T.Color(color))
  }
  return (s, t, cam) => {
    body.count = canopies.count = 0
    for (let i = 0; i < s.people; i++) {
      let u = (s.ticks / 10 + i * 7) % 66,
        walk = true
      let x = (i % 2 ? 1 : -1) * (8.83 + (i % 3) * 0.45),
        z = 12 + Math.min(u, 66 - u) * 1.31,
        angle = u < 33 ? PI : 0
      if (i % 4 === 0) {
        ;[x, z] = [z, -x]
        angle += PI / 2
      }
      if (i % 4 === 1) {
        z = -z
        x += 20 * Math.pow(Math.abs(z) / 72, 2) * (3 - (2 * Math.abs(z)) / 72)
        angle += PI
      }
      if (i === 0 || i === 1) {
        const sig = s.signals.D2
        walk = sig.phase === 'walk'
        const f = walk ? Math.min(1, (sig.walk || 0) / 9.8) : 0
        x = (i ? 1 : -1) * (8.77 - 17.54 * f) * (sig.side || 1)
        z = 8.42 + i * 1.17
        angle = (Math.sign((i ? 1 : -1) * (sig.side || 1)) * PI) / 2
      }
      const dist = Math.hypot(cam.x - x, cam.z - z)
      if (dist > 145) continue
      const base = matrix(x, 0.18, z, 1, 1, 1, angle)
      const part = (color, ...a) => piece(body, matrix(...a).premultiply(base), color)
      const shirt = palette[i % 7],
        skin = i % 2 ? '#884c37' : '#b07751'
      mixer.setTime(s.ticks / 10 + i * 0.19)
      let a = walk ? pivot.rotation.x : Math.sin(t + i) * 0.04
      part(shirt, 0, 1.095, 0, 0.39, 0.65, 0.245)
      part(skin, 0, 1.57, 0, 0.23, 0.29, 0.235)
      part('#21202a', 0, 1.715, 0.016, 0.25, 0.12, 0.26)
      for (const side of [-1, 1]) {
        part('#212536', side * 0.11, 0.42, -side * a * 0.31, 0.165, 0.79, 0.177, 0, 0, -side * a)
        if (dist < 70)
          part(skin, side * 0.252, 1.075, side * a * 0.24, 0.116, 0.53, 0.121, 0, 0, side * a)
      }
      if (i % 3 !== 2 && s.weather.includes('rain')) {
        piece(canopies, matrix(0, 1.99, 0, 1.25, 0.32, 1.25).premultiply(base), palette[(i + 2) % 7])
        part('#333641', 0.19, 1.61, 0, 0.028, 0.9, 0.028)
      }
    }
    for (const mesh of [body, canopies]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
