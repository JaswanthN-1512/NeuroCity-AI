import * as T from 'three'
import { canvas, seeded, PI, matrix } from '../engine/kit'

// Wet pavers and small details around the four approaches, including a
// beach-side food court. Opaque geometry shares the street instance pools.
export function promenade(k, city) {
  const rand = seeded(city.seed + 93)
  function surface(grass) {
    const map = canvas(512, 512, (c, w, h) => {
      c.fillStyle = grass ? '#354631' : '#686360'
      c.fillRect(0, 0, w, h)
      for (let x = 0; x < 512; x += 32)
        for (let z = 0; z < 512; z += 16) {
          c.fillStyle = 'rgba(240,230,225,' + rand() * 0.12 + ')'
          if (!grass) c.fillRect(x, z, 30, 14)
        }
      for (let j = 0; j < 58000; j++) {
        c.fillStyle = rand() > 0.45 ? '#ddd4ba32' : '#0d132a3e'
        c.fillRect(rand() * 512, rand() * 512, grass ? 4 : 1, grass ? 3 : 1)
      }
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(3, 4)
    return new T.MeshLambertMaterial({ map })
  }
  const lawn = surface(true),
    pavers = surface(false)
  for (const [x, z, w, d] of [
    [33, -34, 22, 43],
    [15, -21, 10, 21],
    [-29, -29, 39, 38],
    [-33, 25, 46, 30],
    [32, 27, 42, 35],
    [-2, -46, 18, 26],
    [38, -110, 28, 36],
    [0, -117, 21, 25],
    [39, -144, 20, 16],
  ]) {
    // Centre-line strips and curbs lie above this surface.
    k.plane('#e6dacc', x, 0.002, z, w, d, 0, pavers, -PI / 2)
  }

  k.plane('white', 34, 0.009, -35, 14, 37, 0, lawn, -PI / 2)
  const bush = new T.IcosahedronGeometry(1, 1)
  for (let j = 0; j < 80; j++) {
    const x = 30 + rand() * 10,
      z = -19 - rand() * 32
    k.add(
      bush,
      k.mat,
      matrix(x, 0.48, z, 1.31, 0.61 + rand() * 0.68, 1.06),
      ['#395439', '#657333', '#243c2d'][j % 3],
    )
  }
  for (let i = 0; i < 13; i++) {
    const x = 13 + i * 2
    k.box('#534739', x, 0.68, -12.1, 0.13, 1.35, 0.13)
    if (i < 12) {
      k.box('#9a8062', x + 1, 0.35, -12.1, 2, 0.68, 0.28)
      k.box('#393942', x + 1, 1.23, -12.1, 2, 0.065, 0.065)
    }
    if (i % 3 === 0) {
      k.box('#fee5ab', x, 1.46, -12.1, 0.38, 0.3, 0.38, 0, k.bulbs)
      k.plane('#ffae52', x, 1.45, -12, 2, 2, 0, k.glow)
      k.spot('#ff883a', x, 0.068, -11.3, 2, 3)
    }
  }
  for (const [x, z] of [
    [-14.5, -11.6],
    [15.6, -15.6],
    [20.2, -15.6],
    [-11.7, 16.8],
    [25.5, -15.6],
  ]) {
    const tone = ['#b44727', '#cb8433', '#217674'][Math.floor(rand() * 3)]
    k.box(tone, x, 0.77, z, 2.7, 0.94, 1.33)
    k.box('#c1ada0', x, 1.28, z, 2.93, 0.11, 1.51)
    for (const side of [-1, 1]) {
      k.cyl('#3a3030', x + side * 1.1, 1.72, z, 0.065, 2.22)
      k.box('#151d2a', x + side * 0.96, 0.4, z, 0.19, 0.58, 1.27)
    }
    for (let i = 0; i < 9; i++)
      k.box(i % 2 ? '#efc79a' : tone, x + (i - 4) * 0.35, 2.68, z, 0.35, 0.22, 2.11, 0, k.mat, 0, 0.1)
    k.box('#ffdc85', x, 2.43, z + 0.4, 2, 0.06, 0.08, 0, k.bulbs)
    for (let j = 0; j < 8; j++)
      k.box(
        j % 3 ? '#91462d' : '#dfb556',
        x + rand() * 2.3 - 1.15,
        1.51,
        z + rand() - 0.5,
        0.24,
        0.4,
        0.27,
      )
    k.spot('#ed8931', x, 0.159, z + 0.5, 4.6, 3)
  }
  // Slender utility rails, refuse bins and seats.
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const z = 14 + i * 7.8,
        x = side * 10.45
      if (i % 2 === 0) {
        k.cyl('#24675c', x, 0.69, z, 0.59, 1)
        k.cyl('#282d32', x, 1.21, z, 0.68, 0.16)
      } else {
        k.box('#895843', x, 0.7, z, 0.8, 0.13, 2.8)
        k.box('#75513e', x + side * 0.4, 1, z, 0.1, 0.68, 2.8)
        for (const d of [-1, 1]) k.box('#242330', x, 0.4, z + d, 0.61, 0.52, 0.22)
      }
    }
}
