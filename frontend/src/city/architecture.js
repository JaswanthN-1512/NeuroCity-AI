import * as T from 'three'
import { canvas, PI, label, seeded } from '../engine/kit'

// Individual panes, mullions, curtains and signs are packed onto facade
// textures. Distant towers can share the same four texture variants.
function facade(rand, style, lit) {
  const glass = style % 2
  function draw(c, w, h) {
    c.fillStyle = glass ? '#314456' : ['#b29883', '#8d8886', '#ddc0a5'][style % 3]
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const x = i * 64,
          z = j * 64,
          l = rand()
        c.fillStyle = '#181f2b'
        c.fillRect(x + 4, z + 5, 56, 45)
        const g = c.createLinearGradient(0, z, 0, z + 48)
        const on = l < 0.31
        g.addColorStop(0, on ? '#fff4cd' : glass ? '#778292' : '#414852')
        g.addColorStop(1, on ? (l < 0.18 ? '#ffa254' : '#ddd1ac') : l > 0.8 ? '#141f2e' : '#2b3742')
        c.fillStyle = g
        c.fillRect(x + 6, z + 7, 52, 41)
        c.fillStyle = 'rgba(10,19,29,.64)'
        c.fillRect(x + 32, z + 7, 3, 42)
        c.fillRect(x + 6, z + 16, 51, 2)
        if (l > 0.53) c.fillRect(x + 6, z + 7, 16, 41)
        if (!glass) {
          c.fillStyle = '#c3b7aa'
          c.fillRect(x + 3, z + 50, 58, 3)
        }
        c.fillStyle = 'rgba(5,11,20,.4)'
        c.fillRect(x, z + 54, 64, 5)
      }
    }
  }
  const map = canvas(512, 512, draw)
  const mat = new T.MeshLambertMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffcb98,
    emissiveIntensity: 0.45,
  })
  lit.push(mat)
  return mat
}
export function architecture(k, city, palm) {
  const rand = seeded(city.seed),
    lit = [],
    lots = []
  const mats = [0, 1, 2, 3, 4, 5].map((i) => facade(rand, i, lit))
  const shopNames = [
    ['MARINA  CAFÉ', 'மெரினா காபி', '#913823'],
    ['Chennai Silks', 'சென்னை', '#973f4c'],
    ['PHARMACY', 'மருந்தகம்', '#166555'],
    ['ANAND  STORES', 'ஆனந்த்', '#b85d16'],
    ['SARAVANA', 'உணவகம்', '#344776'],
  ]
  const signs = shopNames.map((a) => label(...a))
  const wall = ['#dab098', '#9ba3ad', '#cfbea8', '#566472', '#bfa791', '#6c727e']
  const shop = label('HOSPITAL', 'CITY GENERAL', '#203249')
  function building(x, z, w, d, f, style, name, details = false) {
    let h = f * 3.25 + 3.8,
      base = wall[style],
      glass = style % 2
    lots.push({ x, z, w, d, h, name })
    k.box(base, x, h / 2, z, w, h, d)
    k.box('#afa79a', x, h + 0.24, z, w + 0.47, 0.53, d + 0.47)
    k.box('#444853', x, h + 0.53, z, w - 0.94, 0.21, d - 0.94)
    k.box(base, x + w * 0.17, h + 1.9, z - d * 0.18, w * 0.34, 2.8, d * 0.32)
    k.cyl('#30303a', x - w * 0.21, h + 1.84, z, 2.48, 2.42)
    if (rand() < 0.64) k.cyl('#545362', x, h + 3.35, z, 0.12, 6.6)
    for (let i = 0; i < 4; i++) {
      let a = (i * PI) / 2,
        u = i % 2 ? d : w,
        v = (i % 2 ? w : d) / 2
      const pt = (dx, dy, off = 0) => [
        x + dx * Math.cos(a) + Math.sin(a) * (v + off),
        dy,
        z - dx * Math.sin(a) + Math.cos(a) * (v + off),
      ]
      for (let j = 0; j < f; j += 6) {
        const height = Math.min(6, f - j) * 3.25
        k.plane(
          'white',
          ...pt(0, 3.69 + j * 3.25 + height / 2, 0.041),
          u - (glass ? 0.35 : 1.62),
          height - 0.62,
          a,
          mats[style],
        )
      }
      if (!details) continue
      for (let y = 6.8; y < h - 0.6; y += 3.25) {
        k.box(base, ...pt(0, y, 0.16), u + 0.25, 0.29, 0.42, a)
        if (!glass) {
          k.box('#afa797', ...pt(-u * 0.22, y, 0.65), u * 0.39, 0.24, 1.55, a)
          k.box('#585556', ...pt(-u * 0.22, y + 0.53, 1.31), u * 0.39, 0.68, 0.1, a)
          k.box('#bbb4ad', ...pt(u * 0.29, y - 0.6, 0.31), 1.1, 0.7, 0.57, a)
          k.box('#534d47', ...pt(u * 0.29, y - 0.6, 0.62), 0.77, 0.48, 0.045, a)
        }
      }
      const count = Math.max(1, Math.floor(u / 6))
      for (let j = 0; j < count; j++) {
        const sw = u / count,
          dx = -u * 0.5 + sw * (j + 0.5)
        k.box('#ffb767', ...pt(dx, 1.5, 0.06), sw - 0.68, 2.49, 0.15, a, k.bulbs)
        for (let m of [-1, 0, 1])
          k.box('#493c38', ...pt(dx + m * (sw * 0.5 - 0.25), 1.57, 0.19), 0.17, 2.9, 0.26, a)
        const index = Math.floor(rand() * 5)
        k.box(
          ['#cd6636', '#973b46', '#388675', '#c89251', '#33547a'][index],
          ...pt(dx, 2.93, 0.82),
          sw - 0.1,
          0.18,
          1.65,
          a,
          k.mat,
          0,
          0.22,
        )
        k.plane('white', ...pt(dx, 3.84, 0.27), sw - 0.12, 1.4, a, signs[index])
        k.spot('#ff8c41', ...pt(dx, 0.24, 1.5), sw, 5, a)
      }
    }
  }
  // The hospital forecourt terminates the graph's service road.
  building(32, -167, 35, 22, 7, 1, 'City General Hospital')
  building(53, -164, 12, 20, 5, 0, 'Trauma centre')
  building(27, -153, 27, 11, 3, 2, 'Emergency department')
  for (const x of [17, 37]) {
    k.cyl('#d2d1c8', x, 2.5, -144, 0.58, 5)
    k.spot('#ffdda2', x, 0.09, -143, 7, 10)
  }
  k.box('#fff1c9', 27, 5, -146, 23, 0.75, 8, 0, k.bulbs)
  k.plane('#ffffff', 34, 22, -155.7, 19, 6.1, 0, shop)
  for (let [w, h] of [
    [5, 1.55],
    [1.55, 5],
  ])
    k.box('#ff3333', 20, 22, -155.5, w, h, 0.38, 0, k.bulbs)
  k.plane('#ff2828', 20, 22, -155.1, 15, 15, 0, k.glow)
  k.plane('white', 27, 6.5, -147.35, 13, 1.8, 0, label('EMERGENCY  24/7', '', '#a92022'))
  const types = [
    'Apartments',
    'Office park',
    'Hotel',
    'Mall',
    'School',
    'Technology centre',
    'Police station',
    'Fire station',
    'Parking',
    'Bus terminal',
    'Restaurant',
    'Residences',
    'Town hall',
    'Fuel station',
    'Bungalows',
    'Warehouse',
  ]
  let serial = 0
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 5; j++) {
      const mid = -185 + i * 74,
        mz = 105 - j * 71
      for (const ox of [-1, 1])
        for (const oz of [-1, 1]) {
          const x = mid + ox * 12.45,
            z = mz + oz * 12
          let f = 2 + Math.floor(rand() * (i === 2 ? 4 : 12))
          if (i === 2 && j === 2 && ox === 1 && oz === 1) f = 3
          const style = i === 2 ? Math.floor(rand() * 3) * 2 : Math.floor(rand() * 6)
          building(
            x,
            z,
            20 + rand() * 3,
            19 + rand() * 3,
            f,
            style,
            types[serial++ % types.length],
            i === 2 && j > 0 && j < 5,
          )
        }
    }
  for (const z of [37, 106]) building(33, z, 18, 28, 4, 2, 'Seafront apartments', true)
  for (let i = 0; i < 108; i++) {
    const x = i < 62 ? -310 + rand() * 356 : -255 - rand() * 124,
      z = i < 62 ? -250 - rand() * 174 : 195 - rand() * 435
    building(
      x,
      z,
      14 + rand() * 16,
      16 + rand() * 16,
      4 + Math.floor(rand() * 26),
      Math.floor(rand() * 6),
      'Skyline',
    )
  }
  for (const obj of city.additions)
    if (obj.kind === 'building') building(...obj.end, 16, 16, obj.floors, 2, obj.name, true)
  // Promenade, beach, benches, bus shelter and fishing boats.
  k.box('#676453', -202, -0.47, -46, 542, 0.92, 850)
  k.box('#d9ad7b', 78, -0.78, -46, 22, 0.8, 830)
  k.box('#bbab9e', 63, 0.05, -46, 10, 0.24, 830)
  for (let i = -261; i < 186; i += 3) {
    k.box('#5a4d4a', 67, 0.73, i, 0.15, 1.31, 0.15)
    for (const y of [0.72, 1.22]) k.box('#8d7563', 67, y, i, 0.09, 0.1, 3.06)
    if (i % 12 === 0) palm(62, i, 7 + rand() * 4)
    if (i % 24 === 0) {
      k.box('#613829', 64, 0.72, i, 1, 0.13, 3)
      for (const dz of [-1, 1]) k.box('#363639', 64, 0.45, i + dz, 0.67, 0.57, 0.35)
    }
  }
  for (let i = 0; i < 23; i++) {
    const x = 112 + rand() * 180,
      z = -rand() * 395
    k.box('#503e38', x, -1.15, z, 9, 1.3, 3)
    k.box('#ecd1a8', x, -0.24, z, 3, 1.6, 2.5)
    k.cyl('#574647', x, 1.4, z, 0.12, 6)
  }
  for (const x of [-36, -32, -28]) k.cyl('#404350', x, 1.65, -10.31, 0.13, 3.2)
  k.box('#266d77', -32, 3.28, -9.45, 9, 0.25, 2.22)
  k.box('#5b4332', -32, 0.78, -9.63, 7, 0.14, 0.76)
  k.plane('white', -32, 2.41, -10.16, 7, 1.26, 0, label('MTC   •   MARINA', '', '#215063'))
  return { lots, lit }
}
