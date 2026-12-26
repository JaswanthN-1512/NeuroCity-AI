import { promenade } from './promenade'
import * as T from 'three'
import { Kit, PI, seeded } from '../engine/kit'
import { streetKit } from './streets'
import { architecture } from './architecture'

export function world(scene, city) {
  const root = new T.Group()
  scene.add(root)
  const k = new Kit(root),
    rand = seeded(city.seed + 11)
  const pinnae = [],
    colors = []
  function leaf(a, b, c, col) {
    pinnae.push(...a, ...b, ...c)
    const cc = new T.Color(col)
    for (let j = 0; j < 3; j++) colors.push(cc.r, cc.g, cc.b)
  }
  function palm(x, z, h) {
    const lean = rand() - 0.5
    k.cyl('#594236', x - lean / 2, h * 0.5, z, 0.34, h, 0, lean / h)
    k.cyl('#393028', x - lean, h - 0.43, z, 0.59, 1.3)
    k.spot('#170d0d', x, 0.19, z, 3, 3)
    for (let i = 0; i < 13; i++) {
      const a = 2.4 * i,
        len = 2.3 + rand() * 1.85,
        rise = rand() * 3.3 + 0.34
      const col = ['#254224', '#525927', '#254a2e', '#354d1e', '#1d3526'][i % 5]
      const p = (t, s, y) => [
        x - lean + Math.sin(a) * len * t + Math.cos(a) * s,
        h + rise * t - 2.37 * t * t - y,
        z + Math.cos(a) * len * t - Math.sin(a) * s,
      ]
      for (let j = 0; j < 8; j++) {
        const t = j / 8,
          w = 0.38 * Math.sin(PI * (t + 0.1))
        for (const sign of [-1, 1])
          leaf(p(t, 0, 0), p(t + 0.17, sign * w, w * 0.94), p(t + 0.158, 0, 0), col)
      }
    }
  }
  promenade(k, city)
  const update = streetKit(k, city, palm)
  const { lots, lit } = architecture(k, city, palm)
  const tree = new T.IcosahedronGeometry(1, 0)
  for (let i = 0; i < 96; i++) {
    const x = 31 + rand() * 12,
      z = -14 - rand() * 46
    const fx = i < 92 ? -12 - Math.floor(i / 23) * 73 : x,
      fz = i < 92 ? -198 + rand() * 330 : z
    if (Math.min(...[0, 70, 140, -72, -142, -214].map((a) => Math.abs(a - fz))) < 10) continue
    const h = 2.65 + rand() * 3
    k.cyl('#554439', fx, h / 2, fz, 0.38, h)
    for (let l = 0; l < 7; l++)
      k.add(
        tree,
        k.mat,
        new T.Matrix4()
          .makeScale(1.7, 1.6, 1.6)
          .setPosition(fx + rand() * 3 - 1.5, h + rand() * 2, fz + rand() * 3 - 1.5),
        ['#304b2e', '#40522b', '#546030'][l % 3],
      )
  }
  for (const z of [-107, -96, -82, -57, -42, -28, -13]) palm(27 + rand() * 4, z, 6 + rand() * 4)
  const leaves = new T.BufferGeometry()
  leaves.setAttribute('position', new T.Float32BufferAttribute(pinnae, 3))
  leaves.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  leaves.computeVertexNormals()
  root.add(new T.Mesh(leaves, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })))
  k.finish()
  return {
    lots,
    root,
    k,
    update(s, night) {
      update(s)
      k.bulbs.color.setScalar(0.25 + night * 0.96)
      k.glow.opacity = night * (s.economy ? 0.32 : 1)
      for (const mat of lit) mat.emissiveIntensity = 0.03 + night * 0.56
    },
  }
}
