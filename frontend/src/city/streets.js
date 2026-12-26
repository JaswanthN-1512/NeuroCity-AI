import * as T from 'three'
import { asphalt } from '../engine/sky'
import { PI, label, canvas, matrix } from '../engine/kit'

export function sample(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const [x, z] = pts[i - 1],
      dx = pts[i][0] - x,
      dz = pts[i][1] - z,
      len = Math.hypot(dx, dz)
    if (d <= len || i === pts.length - 1)
      return [x + (dx * d) / len, z + (dz * d) / len, Math.atan2(-dx, -dz)]
    d -= len
  }
}
export function elevation(road, d) {
  if (road?.kind !== 'Flyover') return 0
  const t = T.MathUtils.clamp((Math.min(d, road.length - d) - 12) / 54, 0, 1)
  return 5.5 * t * t * (3 - 2 * t)
}
function pavement(k, road, mat) {
  const v = [],
    indices = []
  const w = road.lanes * 3.6 + 0.45,
    pts = road.points
  pts.forEach(([x, z], i) => {
    const a = pts[Math.max(i - 1, 0)],
      b = pts[Math.min(i + 1, pts.length - 1)]
    const angle = Math.atan2(b[0] - a[0], b[1] - a[1])
    for (const s of [-w, w])
      v.push(x + Math.cos(angle) * s, 0.025 + elevation(road, i * 2), z - Math.sin(angle) * s)
    const j = i * 2
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setIndex(indices)
  k.root.add(new T.Mesh(g, mat))
}
export function streetKit(k, city, palm) {
  const asphaltMat = asphalt(),
    signals = []
  const pole = '#46474b',
    paint = '#ccccbc'
  const bulb = new T.MeshBasicMaterial()
  const arrow = new T.MeshBasicMaterial({
    map: canvas(96, 128, (c) => {
      c.fillStyle = 'white'
      c.fill(new Path2D('M 48 0 L 92 60 H 60 V 126 H 36 V 60 H 4 Z'))
    }),
    transparent: true,
    depthWrite: false,
  })
  for (const road of city.roads) {
    pavement(k, road, asphaltMat)
    const { points: pts, lanes, length: L } = road,
      w = lanes * 3.6
    const point = (d, s) => {
      const [x, z, a] = sample(pts, d)
      return [x + Math.cos(a) * s, z - Math.sin(a) * s, a]
    }
    function strip(d, s, y, width, h, len, c, mat) {
      const [x, z, a] = point(d, s)
      const dy = (elevation(road, d + 1) - elevation(road, d - 1)) / 2
      k.box(
        c,
        x,
        y + elevation(road, d),
        z,
        width,
        h,
        len * Math.sqrt(1 + dy * dy),
        a,
        mat,
        0,
        Math.atan(dy),
      )
    }
    if (road.kind === 'Flyover') {
      for (let d = 16; d < L - 14; d += 2) {
        strip(d, 0, -0.4, 2 * w + 0.75, 0.74, 2.09, '#877d76')
        for (const sign of [-1, 1]) strip(d, sign * (w + 0.65), 0.62, 0.24, 1.14, 2.11, '#ac9b86')
        if (d % 16 === 0) strip(d, 0, -elevation(road, d) / 2, 3.5, elevation(road, d), 1.53, '#817878')
      }
      const [x, z, a] = point(L / 2, 0)
      k.box('#a4a098', x, 0.03, z, 48, 0.11, 6, a)
    }
    if (road.kind === 'Roundabout') {
      const [x, z] = pts.at(-1)
      k.cyl('#393745', x, 0.04, z, 19, 0.08)
      k.cyl('#e1b44f', x, 0.23, z, 7.3, 0.45)
      k.cyl('#475628', x, 0.45, z, 6.9, 0.22)
      palm(x, z, 6)
    }
    for (let d = 9; d < L - 9; d += 2) {
      strip(d, 0, 0.048, 0.13, 0.012, 2.07, '#d39d4c', k.flat)
      if (road.kind === 'Divided' || road.kind === 'Highway')
        strip(d, 0, 0.26, 0.55, 0.45, 2.05, d % 4 === 1 ? '#ffa812' : '#23232b')
      for (let s of [-1, 1]) {
        strip(d, s * (w - 0.04), 0.045, 0.095, 0.012, 2.05, paint, k.flat)
        strip(d, s * (w + 1.84), 0.065, 3.05, 0.2, 2.17, '#88878a')
        strip(d, s * (w + 0.36), 0.175, 0.38, 0.3, 2.04, d % 4 === 1 ? '#e5a433' : '#26272d')
        if (lanes > 1 && d % 6 === 1 && d > 12)
          strip(d, s * 3.6, 0.052, 0.125, 0.012, 2.9, paint, k.flat)
      }
    }
    for (const s of [-1, 1]) {
      if (L < 24) continue
      const d = s === 1 ? 9 : L - 9
      for (let i = -w + 0.44; i < w; i += 0.88) strip(d, i, 0.064, 0.455, 0.01, 2.65, paint, k.flat)
      strip(d + s * 2, (s * w) / 2, 0.068, w, 0.012, 0.23, paint, k.flat)
      const near = Math.abs(pts[0][0]) < 95 && Math.abs(pts[0][1]) < 157
      if (near) {
        const [ax, az, ay] = point(d + s * 6, s * 1.87)
        k.plane('#ddddcd', ax, 0.077, az, 1, 2, ay + (s > 0 ? PI : 0), arrow, -PI / 2)
      }
      const [x, z, a] = point(d + s * 0.65, s * (w + 0.81)),
        yaw = a + (s === 1 ? PI : 0)
      k.cyl(pole, x, 2.22, z, 0.14, 4.44)
      k.cyl('#212836', x, 0.55, z, 0.27, 0.89)
      k.box('#151a22', x, 3.83, z, 0.55, 1.59, 0.41, yaw)
      k.box('#a4a192', x, 3.83, z, 0.61, 1.66, 0.25, yaw)
      const id = s === 1 ? road.a : road.b
      for (let j = 0; j < 3; j++) {
        const bx = x + Math.sin(yaw) * 0.224,
          bz = z + Math.cos(yaw) * 0.224,
          by = 4.32 - j * 0.49
        const m = matrix(bx, by, bz, 0.37, 0.075, 0.37, yaw, 0, PI / 2)
        signals.push({
          m,
          id,
          j,
          axis: road.axis,
          halo: matrix(bx + Math.sin(yaw) * 0.09, by, bz + Math.cos(yaw) * 0.09, 2.5, 2.5, 1, yaw),
          spot: matrix(
            x - s * Math.cos(a) * 1.3,
            0.09,
            z + s * Math.sin(a) * 1.3,
            1.5,
            5,
            1,
            yaw,
            0,
            -PI / 2,
          ),
        })
      }
      for (let l = 16; l < L - 11; l += 24) {
        if (road.kind === 'Flyover') continue
        const [x, z, b] = point(l, s * (w + 1.13))
        k.cyl(pole, x, 3.74, z, 0.135, 7.4)
        k.cyl('#2c3036', x, 0.75, z, 0.31, 1.28)
        k.box(pole, x - s * 0.84 * Math.cos(b), 7.46, z + s * 0.84 * Math.sin(b), 1.8, 0.11, 0.13, b)
        let xx = x - s * 1.74 * Math.cos(b),
          zz = z + s * 1.74 * Math.sin(b)
        k.box('#fff6bb', xx, 7.34, zz, 0.75, 0.14, 0.37, b, k.bulbs)
        if (near) {
          k.plane('#ffb359', xx, 7.26, zz, 4, 4, b, k.glow)
          k.plane('#ffb359', xx, 7.26, zz, 4, 4, b + PI / 2, k.glow)
          k.spot('#f48134', xx, 0.084, zz, 5.6, 10, b)
          k.spot('#ffcf77', xx, 0.085, zz, 1, 8, b)
          if (l + 8 < L - 10) {
            const [tx, tz] = point(l + 8, s * (w + 2.7))
            palm(tx, tz, 6 + (l % 5))
          }
        }
      }
    }
  }
  const bulbs = new T.InstancedMesh(k.cylGeo, bulb, signals.length),
    halo = new T.InstancedMesh(k.planeGeo, k.glow, signals.length * 2)
  k.root.add(bulbs, halo)
  signals.forEach(({ m }, i) => bulbs.setMatrixAt(i, m))
  const colors = ['#ff2720', '#ffad27', '#35ff9f'].map((c) => new T.Color(c)),
    off = new T.Color('#221e22')
  let last = ''
  function update(s) {
    const key = JSON.stringify(s.signals)
    if (key === last) return
    last = key
    let n = 0
    signals.forEach(({ id, j, axis, halo: h, spot }, i) => {
      const sig = s.signals[id]
      const active =
        sig?.phase === 'off'
          ? -1
          : sig?.axis !== axis
            ? 0
            : sig.phase === 'green'
              ? 2
              : sig.phase === 'yellow'
                ? 1
                : 0
      bulbs.setColorAt(i, j === active ? colors[j] : off)
      if (j === active) {
        for (let m of [h, spot]) {
          halo.setMatrixAt(n, m)
          halo.setColorAt(n++, colors[j])
        }
      }
    })
    bulbs.instanceColor.needsUpdate = halo.instanceMatrix.needsUpdate = true
    if (halo.instanceColor) halo.instanceColor.needsUpdate = true
    halo.count = n
    halo.frustumCulled = false
  }
  // Bilingual wayfinding on the far side of the junction.
  for (const side of [-1, 1]) k.cyl('#5c6168', side * 7.95, 3.55, -10, 0.24, 7.1)
  for (const y of [5.75, 6.72]) k.box('#727680', 0, y, -10, 16, 0.13, 0.19)
  for (const [i, txt, ta] of [
    [-1, '←  Mylapore', 'மயிலாப்பூர்'],
    [0, '↑  Hospital', 'மருத்துவமனை'],
    [1, 'Marina  →', 'மெரினா'],
  ]) {
    const x = i * 4.72
    k.box('#424545', x, 6.29, -9.8, 4.6, 1.64, 0.15)
    k.plane('white', x, 6.29, -9.71, 4.53, 1.56, 0, label(txt, ta, '#125548'))
  }
  return update
}
