import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const sizes = {
  Sedan: [1.83, 1.48, 4.3],
  SUV: [1.94, 1.83, 4.6],
  Hatchback: [1.78, 1.5, 3.8],
  Ambulance: [2.18, 2.59, 5.6],
  Van: [2, 2.34, 5],
  Auto: [1.43, 1.84, 2.8],
  Motorcycle: [0.68, 1.44, 2.1],
  Truck: [2.4, 3.25, 7],
  Bus: [2.54, 3.21, 9],
  Police: [1.86, 1.54, 4.4],
  'Fire engine': [2.47, 3.15, 7],
}
// Local forward is -Z. Bake colored parts into one geometry per body type.
export function body(type, paint = '#eeeef0') {
  const [w, h, l] = sizes[type],
    p = []
  function box(color, x, y, z, sx, sy, sz, round = 0, angle = 0) {
    const g = round
      ? new RoundedBoxGeometry(sx, sy, sz, 1, round)
      : new T.BoxGeometry(sx, sy, sz).toNonIndexed()
    g.rotateX(angle).translate(x, y, z)
    const c = new T.Color(color),
      arr = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    p.push(g)
  }
  const glass = '#223444',
    black = '#181c26',
    red = '#df202a',
    white = '#fffbf4',
    silver = '#a2acb4'
  const bus = type === 'Bus',
    truck = ['Truck', 'Fire engine'].includes(type),
    medic = type === 'Ambulance',
    rick = type === 'Auto',
    bike = type === 'Motorcycle'
  if (bus || type === 'Fire engine') paint = '#c33123'
  if (medic || type === 'Police') paint = white
  if (rick) paint = '#ffb714'
  box(black, 0, 0.39, 0, w * 0.95, 0.32, l * 0.95, 0.12)
  if (bike) {
    box(paint, 0, 0.73, 0, 0.55, 0.47, 1.6, 0.14)
    box('#38526f', 0, 1.18, 0.03, 0.52, 0.73, 0.55, 0.14, -0.14)
    box(black, 0, 1.69, -0.08, 0.42, 0.46, 0.45, 0.19)
  } else if (h > 2 || rick) {
    const split = truck || medic || type === 'Van'
    box(paint, 0, 0.77, 0, w, 0.85, l, 0.14)
    box(glass, 0, (h + 1.11) * 0.5, 0, w * 0.979, h - 1.11, l * 0.984, 0.13)
    box(rick ? black : paint, 0, h - 0.08, 0, w, 0.2, l, 0.11)
    const z0 = -l * 0.5 + 1.49
    if (split) box(paint, 0, (h + 1.03) / 2, 0.73, w, h - 1.03, l - 1.46, 0.095)
    for (let s of [-1, 1]) {
      const x = s * w * 0.485
      box(rick ? black : paint, x, h * 0.68, -l * 0.48, 0.105, h * 0.57, 0.14)
      if (split) {
        for (let j = 0; j < 3; j++)
          box(
            truck ? silver : glass,
            s * w * 0.5,
            h * 0.72,
            z0 + 0.68 + (j * (l - 1.55)) / 3,
            0.042,
            h * 0.29,
            (l - 1.64) / 3 - 0.12,
          )
        box(medic ? red : '#eaa725', s * w * 0.501, 1.07, 0.65, 0.045, 0.2, l - 1.3)
      } else if (bus) {
        for (let j = 0; j < 8; j++) box('#413532', x, 2, j * 1.03 - 3.56, 0.096, 1.87, 0.094)
        box('#ffba45', s * w * 0.5, 1.08, 0, 0.06, 0.21, l)
      }
    }
    if (medic) {
      box(red, 0, 0.72, l * 0.5, 2.1, 0.2, 0.036)
      box('#667280', 0, 1.48, l * 0.5, 0.026, 1.99, 0.052)
      for (let s of [-1, 1]) {
        box(glass, s * 0.485, 1.83, l * 0.505, 0.82, 0.68, 0.046, 0.02)
        box(red, s * 0.96, 1.23, l * 0.5, 0.175, 0.66, 0.05)
        box(silver, s * 0.37, 1.31, l * 0.51, 0.26, 0.06, 0.04)
      }
      box(white, 0, h + 0.07, 0.04, 1.3, 0.19, 1.26, 0.08)
      box(black, 0, h + 0.09, -1.47, 1.82, 0.16, 0.41)
      for (let [a, b] of [
        [0.65, 0.19],
        [0.19, 0.65],
      ])
        box(red, 0, h + 0.175, 0.04, a, 0.03, b)
    }
  } else {
    box(paint, 0, 0.73, 0, w, 0.78, l, 0.23)
    box(glass, 0, (h + 0.85) / 2, 0.11, w * 0.91, h - 0.84, l * 0.68, 0.23)
    box(paint, 0, h - 0.06, 0.15, w * 0.85, 0.16, l * 0.49, 0.075)
    for (let s of [-1, 1]) {
      box(black, s * w * 0.45, (h + 0.94) / 2, 0.16, 0.09, h - 0.93, 0.101)
      box(paint, s * w * 0.445, (h + 0.92) / 2, l * 0.3, 0.1, h - 0.94, 0.2, 0, -0.47)
    }
  }
  box(black, 0, 0.5, l / 2, w * 0.94, 0.17, 0.15)
  box('#ffcb45', 0, 0.69, l / 2 + 0.04, 0.6, 0.16, 0.03)
  box('#1f2632', 0, 0.68, -l / 2, w * 0.5, 0.31, 0.044)
  for (let s of [-1, 1]) {
    box(black, s * w * 0.544, Math.min(1.47, h * 0.77), -l * 0.288, 0.23, 0.17, 0.21)
    box('#fff5d9', s * w * 0.33, 0.89, -l / 2, w * 0.25, 0.175, 0.06)
    box('#ff2520', s * w * 0.35, 0.91, l / 2, w * 0.25, 0.184, 0.06)
  }
  return mergeGeometries(p)
}
