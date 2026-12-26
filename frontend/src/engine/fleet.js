import * as T from 'three'
import { body, sizes } from './models'
import { PI, matrix, glowMap, lampMaterial, canvas } from './kit'

export function interpolate(v, last, f) {
  if (!last || last.type !== v.type || Math.hypot(last.x - v.x, last.z - v.z) > 15) return v
  const delta = v.yaw - last.yaw
  return {
    ...v,
    x: T.MathUtils.lerp(last.x, v.x, f),
    z: T.MathUtils.lerp(last.z, v.z, f),
    yaw: last.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * f,
  }
}
export function fleet(scene, model) {
  const group = new T.Group()
  scene.add(group)
  const mat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 33, specular: 0x6c6461 })
  const tireMat = new T.MeshLambertMaterial(),
    emit = new T.MeshBasicMaterial()
  const glow = lampMaterial(glowMap())
  const pools = []
  function pool(geo, material, n) {
    const mesh = new T.InstancedMesh(geo, material, n)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = material === mat
    group.add(mesh)
    pools.push(mesh)
    return (m, c = 'white') => {
      const i = mesh.count++
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new T.Color(c))
    }
  }
  const bodies = {}
  for (let kind in sizes)
    bodies[kind] = pool(kind === 'Ambulance' ? model.clone() : body(kind), mat, 110)
  const tire = pool(new T.CylinderGeometry(1, 1, 1, 10), tireMat, 1000)
  const lamps = pool(new T.BoxGeometry(), emit, 700)
  const plane = new T.PlaneGeometry()
  const halo = pool(plane, glow, 1200)
  const shadow = pool(
    plane,
    new T.MeshBasicMaterial({
      map: glowMap(),
      color: '#000000',
      transparent: true,
      depthWrite: false,
      opacity: 1,
    }),
    120,
  )
  const decal = pool(
    plane,
    new T.MeshBasicMaterial({
      map: canvas(512, 104, (c, w, h) => {
        c.fillStyle = 'white'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#ce1620'
        c.font = '900 73px Arial'
        c.textAlign = 'center'
        c.fillText('AMBULANCE', 256, 78, 500)
      }),
    }),
    12,
  )
  const colors = [
    '#df4835',
    '#eeeff7',
    '#7798bb',
    '#fdedd1',
    '#505873',
    '#e3e4f2',
    '#c6b7a4',
    '#687788',
    '#2a343e',
  ]
  return function draw(cars, t, night, wet, cam) {
    for (const m of pools) m.count = 0
    for (const v of cars) {
      const { type, x, z, yaw: a, id } = v
      const [w, h, l] = sizes[type]
      const far = Math.hypot(x - cam.x, z - cam.z)
      const space = matrix(x, 0.093 + v.y, z, 1, 1, 1, a, 0, v.slope)
      const tr = (...args) => matrix(...args).premultiply(space)
      const paint = ['Sedan', 'Hatchback', 'SUV', 'Van', 'Truck'].includes(type)
        ? colors[id % colors.length]
        : 'white'
      bodies[type](space, paint)
      if (far > 150) continue
      shadow(tr(0, 0.012, 0, w * 2.4, l * 1.92, 1, 0, 0, -PI / 2))
      if (type === 'Ambulance') decal(tr(0, 2.34, l / 2 + 0.04, 1.8, 0.335, 1))
      for (const s of [-1, 1]) {
        if (far < 95) {
          const r = l > 6 ? 0.456 : 0.332
          for (let end of [-1, 1]) {
            const x = s * (w * 0.5 - 0.1),
              z = end * l * 0.318
            tire(tr(x, r, z, r, 0.245, r, 0, PI / 2, -v.travel / r), '#171820')
            tire(tr(x + s * 0.13, r, z, r * 0.58, 0.032, r * 0.58, 0, PI / 2, -v.travel / r), '#92929c')
            if (far < 36)
              lamps(tr(x + s * 0.16, r, z, 0.022, r * 0.84, 0.067, 0, 0, -v.travel / r), '#424249')
          }
        }
        for (const back of [false, true]) {
          const x = s * w * 0.34,
            z = (back ? 1 : -1) * (l * 0.5 + 0.06)
          const c = back ? (v.brake ? '#ff2615' : '#c42614') : '#fff3cd'
          lamps(tr(x, 0.9, z, w * 0.21, 0.15, 0.065), c)
          if ((night > 0.23 || v.brake) && far < 90) {
            const intensity = back && !v.brake ? 0.84 : 1.62
            halo(tr(x, 0.9, z + (back ? 0.08 : -0.08), intensity, intensity, 1), c)
            if (wet)
              halo(
                tr(x, 0.043, z + (back ? 1 : -1), 1.06, back ? 4 : 6, 1, 0, 0, -PI / 2),
                back ? '#e8160c' : '#efa859',
              )
          }
        }
        if (v.unit) {
          const on = Math.floor(t * 5) % 2 === (s === 1 ? 0 : 1)
          const c = s === 1 ? '#ff1626' : '#135dff'
          lamps(tr(s * 0.5, h + 0.18, -1.4, 0.75, 0.21, 0.42), on ? c : '#311f42')
          lamps(tr(s * 0.83, h + 0.02, l * 0.4, 0.31, 0.17, 0.22), on ? c : '#311f42')
          if (on) {
            for (let z of [-1.4, l * 0.4]) {
              halo(tr(s * 0.62, h + 0.2, z, 4.5, 3.4, 1), c)
              halo(tr(s * 0.62, h + 0.2, z, 5, 0.44, 1), c)
            }
            halo(tr(s * 1.06, 0.044, l * 0.4, 3, 9, 1, 0, 0, -PI / 2), c)
          }
        }
      }
    }
    for (const m of pools) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
