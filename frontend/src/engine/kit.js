import * as T from 'three'
export const PI = Math.PI
export function seeded(seed) {
  let a = seed | 0
  return () => {
    a = (Math.imul(1664525, a) + 1013904223) | 0
    return (a >>> 0) / 4294967296
  }
}
export function canvas(w, h, paint) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d', { willReadFrequently: true }), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const glowMap = () =>
  canvas(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [stop, a] of [
      [0, 1],
      [0.09, 0.68],
      [0.28, 0.25],
      [0.6, 0.07],
      [1, 0],
    ])
      grad.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = grad
    c.fillRect(0, 0, 128, 128)
  })
export const lampMaterial = (map) =>
  new T.MeshBasicMaterial({
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  })
export function matrix(x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
  return new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
    new T.Vector3(w, h, d),
  )
}
// Accumulate repeated pieces into a few instance buffers by material.
export class Kit {
  constructor(root) {
    this.root = root
    this.groups = new Map()
    this.batches = []
    this.boxGeo = new T.BoxGeometry()
    this.cylGeo = new T.CylinderGeometry(0.5, 0.5, 1, 9)
    this.planeGeo = new T.PlaneGeometry()
    this.mat = new T.MeshLambertMaterial()
    this.flat = new T.MeshBasicMaterial()
    this.bulbs = new T.MeshBasicMaterial()
    this.glow = lampMaterial(glowMap())
  }
  add(g, m, transform, c) {
    const key = g.uuid + m.uuid
    if (!this.groups.has(key)) this.groups.set(key, { g, m, arr: [] })
    this.groups.get(key).arr.push([transform, new T.Color(c)])
  }
  box(c, x, y, z, w, h, d, ry = 0, mat = this.mat, rz = 0, rx = 0) {
    this.add(this.boxGeo, mat, matrix(x, y, z, w, h, d, ry, rz, rx), c)
  }
  cyl(c, x, y, z, w, h, ry = 0, rz = 0, mat = this.mat) {
    this.add(this.cylGeo, mat, matrix(x, y, z, w, h, w, ry, rz), c)
  }
  plane(c, x, y, z, w, h, ry = 0, mat = this.flat, rx = 0) {
    this.add(this.planeGeo, mat, matrix(x, y, z, w, h, 1, ry, 0, rx), c)
  }
  spot(c, x, y, z, w, h, ry = 0) {
    this.plane(c, x, y, z, w, h, ry, this.glow, -PI / 2)
  }
  cull(camera) {
    // Compact each material pool when the view changes. GPU instancing alone
    // only culls the entire batch, even when most lamps are behind us.
    const p = camera.position,
      d = camera.getWorldDirection(new T.Vector3())
    if (this.p && p.distanceTo(this.p) < 2 && d.dot(this.d) > 0.998) return
    this.p = p.clone()
    this.d = d
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const sphere = new T.Sphere()
    for (const { mesh, arr } of this.batches) {
      let i = 0
      for (const { p: pt, m, c, r } of arr) {
        if (r < 4 && p.distanceToSquared(pt) > 15500) continue
        if (!frustum.intersectsSphere(sphere.set(pt, r + 5))) continue
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i++, c)
      }
      mesh.count = i
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
  }
  finish() {
    for (const { g, m, arr } of this.groups.values()) {
      const mesh = new T.InstancedMesh(g, m, arr.length)
      arr.forEach(([mat, c], i) => {
        mesh.setMatrixAt(i, mat)
        mesh.setColorAt(i, c)
      })
      mesh.receiveShadow = mesh.castShadow = m === this.mat
      this.root.add(mesh)
      if (arr.length > 30) {
        mesh.frustumCulled = false
        this.batches.push({
          mesh,
          arr: arr.map(([m, c]) => {
            const p = new T.Vector3().setFromMatrixPosition(m)
            const r = m.getMaxScaleOnAxis()
            return { p, m, c, r }
          }),
        })
      }
    }
    this.groups.clear()
  }
}
export function label(text, sub, bg = '#124e48', fg = 'white', size = 512) {
  const map = canvas(size, 160, (ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.lineWidth = 4
    ctx.strokeStyle = fg
    ctx.strokeRect(7, 7, w - 14, h - 14)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + (sub ? 57 : 78) + 'px Arial,sans-serif'
    ctx.fillText(text, w / 2, sub ? 99 : 82, w - 36)
    if (sub) {
      ctx.font = 'bold 39px sans-serif'
      ctx.fillText(sub, w / 2, 38, w - 30)
    }
  })
  return new T.MeshBasicMaterial({ map })
}
export function dispose(root) {
  const seen = new Set()
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose()
    for (const m of [o.geometry, o.material, o.material?.map, o.material?.emissiveMap]) {
      if (m && !seen.has(m)) {
        m.dispose()
        seen.add(m)
      }
    }
  })
}
