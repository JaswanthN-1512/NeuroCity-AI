import { memo, lazy } from 'react'
import { useFrame, useThree, Canvas } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Suspense, useEffect, useRef } from 'react'
import * as T from 'three'
import { elevation } from '../city/streets'
import { world } from '../city/world'
import { atmosphere, updateSky } from './sky'
import { fleet, interpolate } from './fleet'
import { pedestrians } from './people'
import { guide } from './route'
import { dispose, seeded } from './kit'
import { live, set, useGame, focus, notice } from '../store'

function rain(scene) {
  const rand = seeded(37),
    pts = []
  for (let i = 0; i < 2400; i++) {
    let x = rand() * 72 - 36,
      y = rand() * 41,
      z = rand() * 72 - 36
    pts.push(x, y, z, x + 0.06, y + 0.64, z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  const drops = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ color: '#e0e7ff', transparent: true, opacity: 0.14, depthWrite: false }),
  )
  scene.add(drops)
  return (pos, t, s, p) => {
    drops.visible = p.rain && s.weather.includes('rain')
    geo.setDrawRange(0, s.weather === 'Heavy rain' ? 4800 : 1550)
    drops.position.set(pos.x, pos.y - ((t * 19) % 14) - 12, pos.z)
  }
}
function Renderer({ city }) {
  const { scene, camera, gl, size, setDpr } = useThree()
  const model = useGLTF('/assets/models/ambulance.glb')
  const render = useRef(null)
  const dim = useRef(size)
  dim.current = size
  useEffect(() => {
    const sky = atmosphere(scene),
      land = world(scene, city),
      draw = fleet(scene, model.nodes.MarinaRescue.geometry),
      route = guide(scene, city),
      shower = rain(scene),
      walk = pedestrians(scene)
    const el = gl.domElement,
      ray = new T.Raycaster(),
      ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
    const pos = new T.Vector3(),
      look = new T.Vector3(),
      origin = new T.Vector3(3.4, 12.7, 34),
      aim = new T.Vector3(-1.3, 1.15, -5)
    const offset = new T.Spherical().setFromVector3(origin.clone().sub(aim))
    let drag = null,
      moved = 0,
      lastMode = -1,
      frames = 0,
      stamp = 0,
      scale = 1,
      age = 0,
      prevHeight = 0
    function down(e) {
      drag = [e.clientX, e.clientY]
      moved = 0
      el.setPointerCapture(e.pointerId)
    }
    function move(e) {
      if (!drag) return
      const dx = e.clientX - drag[0],
        dy = e.clientY - drag[1]
      drag = [e.clientX, e.clientY]
      moved += Math.abs(dx) + Math.abs(dy)
      const f = useGame.getState().settings.sensitivity
      offset.theta -= dx * 0.005 * f
      offset.phi = T.MathUtils.clamp(offset.phi - dy * 0.004 * f, 0.12, 1.55)
    }
    function wheel(e) {
      offset.radius = T.MathUtils.clamp(offset.radius * Math.exp(e.deltaY * 0.001), 6, 246)
    }
    function up(e) {
      drag = null
      if (moved > 5) return
      ray.setFromCamera(
        new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
        camera,
      )
      let best = Infinity,
        hit
      const p = new T.Vector3()
      for (const car of live.current.cars) {
        if (
          ray.ray.intersectSphere(new T.Sphere(new T.Vector3(car.x, 1, car.z), 1.92), p) &&
          p.distanceTo(camera.position) < best
        ) {
          hit = car
          best = p.distanceTo(camera.position)
        }
      }
      for (const b of land.lots) {
        const box = new T.Box3().setFromCenterAndSize(
          new T.Vector3(b.x, b.h / 2, b.z),
          new T.Vector3(b.w, b.h, b.d),
        )
        if (ray.ray.intersectBox(box, p) && p.distanceTo(camera.position) < best) {
          hit = b
          best = p.distanceTo(camera.position)
        }
      }
      if (hit?.id) {
        focus(hit.id)
        notice(hit.type + ' #' + hit.id + ' · Following')
      } else if (hit) notice(hit.name + '  ·  ' + Math.round(hit.h) + ' m')
      else if (ray.ray.intersectPlane(ground, p)) {
        let id = Object.keys(city.nodes).sort(
          (a, b) =>
            Math.hypot(city.nodes[a][0] - p.x, city.nodes[a][1] - p.z) -
            Math.hypot(city.nodes[b][0] - p.x, city.nodes[b][1] - p.z),
        )[0]
        set({ node: id, panel: 'Traffic' })
      }
    }
    function context(e) {
      e.preventDefault()
      set({ error: 'WebGL connection lost. Reload to restore the display.' })
    }
    const listeners = {
      pointerdown: down,
      pointermove: move,
      pointerup: up,
      wheel,
      webglcontextlost: context,
    }
    for (const [key, fn] of Object.entries(listeners)) el.addEventListener(key, fn)
    function frame(dt, time) {
      const { current: s, prev, keys } = live
      if (!s) return
      const { camera: mode, settings: p, selected, aim: target } = useGame.getState()
      const f = Math.min(1, (performance.now() - live.time) / 100),
        old = new Map(prev?.cars.map((v) => [v.id, v]) || [])
      const cars = s.cars.map((v) => interpolate(v, old.get(v.id), f))
      for (const v of cars) {
        const road = city.roads.find(
          (r) => (r.a === v.path[0] && r.b === v.path[1]) || (r.b === v.path[0] && r.a === v.path[1]),
        )
        v.y = elevation(road, v.d)
        v.slope = Math.atan((elevation(road, v.d + 1) - elevation(road, v.d - 1)) / 2)
      }
      const unit = cars.find((v) => v.id === selected) || cars[0]
      if (lastMode !== mode || live.reset) {
        if (mode === 0) {
          aim.set(-1.3, 1.15, -5)
          offset.setFromVector3(origin.clone().sub(aim))
        }
        if (mode === 1) {
          aim.set(-42, 0, -40)
          offset.set(160, 0.65, 0.56)
        }
        if (mode === 2) {
          aim.set(-8, 1.54, -12)
          offset.set(24, 1.566, 0)
        }
        if (mode === 3 || mode === 4) offset.set(15, 1.17, 0)
        if (mode === 5) offset.set(55, 0.86, 0.22)
        if (target) aim.set(target[0], 0, target[1])
        lastMode = mode
        live.reset = false
      }
      const fwd = (keys.w ? 1 : 0) - (keys.s ? 1 : 0),
        side = (keys.d ? 1 : 0) - (keys.a ? 1 : 0)
      if (fwd || side) {
        if ([3, 4, 6].includes(mode)) set({ camera: 5 })
        const a = offset.theta,
          k = dt * Math.max(12, offset.radius * 0.65)
        aim.x = T.MathUtils.clamp(aim.x + k * (side * Math.cos(a) - fwd * Math.sin(a)), -275, 85)
        aim.z = T.MathUtils.clamp(aim.z - k * (side * Math.sin(a) + fwd * Math.cos(a)), -270, 180)
      }
      if ((mode === 3 || mode === 4) && unit) {
        aim.set(unit.x, 1.4 + unit.y, unit.z)
        const angle = unit.yaw + offset.theta
        if (s.status === 'success') {
          pos.set(unit.x + 12, 16, unit.z + 32)
          look.set(unit.x - 4, 5, unit.z - 7)
        } else if (mode === 3) {
          pos.setFromSphericalCoords(offset.radius, offset.phi, angle).add(aim)
          look.set(-Math.sin(angle) * 5, 0.5, -Math.cos(angle) * 5).add(aim)
        } else {
          pos
            .set(-Math.sin(angle) * 3.2, 1.8 + unit.y, -Math.cos(angle) * 3.2)
            .add(new T.Vector3(unit.x, 0, unit.z))
          look.set(-Math.sin(angle) * 10, 0, -Math.cos(angle) * 10).add(pos)
        }
      } else if (mode === 6) {
        pos.set(Math.sin(time * 0.085) * 95, 54, -40 + Math.cos(time * 0.085) * 95)
        look.set(0, 5, -47)
      } else {
        pos.setFromSpherical(offset).add(aim)
        look.copy(aim)
      }
      for (const b of land.lots)
        if (Math.abs(pos.x - b.x) < b.w * 0.5 + 0.4 && Math.abs(pos.z - b.z) < b.d * 0.5 + 0.4)
          pos.y = Math.max(pos.y, b.h + 4)
      pos.y = Math.max(pos.y, 1.65)
      camera.position.lerp(pos, age === 0 || mode === 4 ? 1 : 1 - Math.exp(-dt * 8))
      const q = camera.quaternion.clone()
      camera.lookAt(look)
      if (age > 0) camera.quaternion.slerp(q, mode === 4 ? 0 : Math.exp(-dt * 10))
      if (!s.paused) age += dt
      const night = updateSky(scene, sky, s, age, dt)
      land.k.cull(camera)
      land.update(s, night)
      walk(s, age, pos)
      draw(cars, p.reduced ? 0 : age, night, p.reflections !== false && s.weather.includes('rain'), pos)
      route(s, age)
      shower(camera.position, age, s, p)
      if (time - (live.lastDistrict || 0) > 1) {
        live.lastDistrict = time
        const zones = [
          [6, 0],
          [-51, 71],
          [-121, 6],
          [-187, -106],
          [21, -142],
          [-206, 80],
          [-137, -177],
          [-85, -78],
        ]
        const closest = zones.map(([x, z]) => Math.hypot(x - camera.position.x, z - camera.position.z))
        const district = city.districts[closest.indexOf(Math.min(...closest))]
        if (district !== useGame.getState().district) set({ district })
      }
      live.perf.position = camera.position
      live.perf.direction = camera.getWorldDirection(new T.Vector3())
      gl.shadowMap.enabled = p.shadows
      frames++
      if (time - stamp > 1) {
        const fps = frames / (time - stamp)
        Object.assign(live.perf, {
          fps: Math.round(fps * 10) / 10,
          ms: Math.round(1000 / fps),
          calls: gl.info.render.calls,
          tris: gl.info.render.triangles,
          assets: gl.info.memory.textures,
        })
        if (p.auto && time > 3)
          scale = T.MathUtils.clamp(scale + (fps < 26 ? -0.12 : fps > 51 ? 0.04 : 0), 0.64, 1)
        if (!p.auto) scale = 1
        stamp = time
        frames = 0
      }
      const height = Math.round(Math.min(p.height, dim.current.height * devicePixelRatio) * scale)
      if (height !== prevHeight || dim.current.height !== live.perf.canvasH) {
        setDpr(height / dim.current.height)
        prevHeight = height
        live.perf.canvasH = dim.current.height
        live.perf.height = height
      }
    }
    render.current = frame
    set({ ready: true })
    return () => {
      render.current = null
      sky.light.shadow.dispose()
      for (const [key, fn] of Object.entries(listeners)) el.removeEventListener(key, fn)
      dispose(scene)
      scene.clear()
    }
  }, [city])
  const fence = useRef(null)
  useFrame(({ clock }, dt) => {
    // Skip submissions while the GPU is still processing the previous frame.
    // This prevents a deep graphics queue starving input on integrated GPUs.
    const ctx = gl.getContext()
    if (fence.current) {
      if (ctx.clientWaitSync(fence.current, 0, 0) === ctx.TIMEOUT_EXPIRED) return
      ctx.deleteSync(fence.current)
    }
    const time = clock.elapsedTime
    render.current?.(Math.min(0.25, time - (live.lastRender || time - dt)), time)
    live.lastRender = time
    gl.render(scene, camera)
    fence.current = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)
    ctx.flush()
  }, 1)
  return null
}
const Barriers = lazy(() => import('./Barriers'))
function Scene() {
  const blocked = useGame((s) => Boolean(s.state?.closed?.length))
  const city = useGame((s) => s.city)
  return (
    <Canvas
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      camera={{ fov: 50, near: 0.18, far: 1800 }}
      dpr={1}
    >
      <Suspense fallback={null}>{city && <Renderer city={city} />}</Suspense>
      {city && blocked && (
        <Suspense fallback={null}>
          <Barriers />
        </Suspense>
      )}
    </Canvas>
  )
}
export default memo(Scene)
