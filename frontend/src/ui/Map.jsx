import { useGame, live, set } from '../store'
import { useEffect, useRef } from 'react'
export function MapView({ large = false, traffic = false }) {
  const { city, state: s } = useGame(),
    ref = useRef()
  const w = large ? 600 : 250,
    h = large ? 475 : 184
  const unit = s.cars.find((v) => v.unit && !v.arrived)
  const zoom = large ? 1.12 : 0.74,
    ox = large ? 370 : 143 - Math.min(0, (unit?.x || 0) + 85) * zoom,
    oy = large ? 245 : 135 - Math.max(0, (unit?.z || 0) - 28) * zoom
  const x = (n) => ox + n * zoom,
    z = (n) => oy + n * zoom
  useEffect(() => {
    if (!city || !s) return
    const c = ref.current.getContext('2d', { willReadFrequently: true })
    c.setTransform(2, 0, 0, 2, 0, 0)
    c.fillStyle = '#10212a'
    c.fillRect(0, 0, w, h)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    function line(pts, col, width) {
      c.beginPath()
      pts.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x(a), z(b)))
      c.strokeStyle = col
      c.lineWidth = width
      c.stroke()
    }
    for (let i = -365; i < 50; i += 16)
      for (let j = -294; j < 210; j += 19) {
        c.fillStyle = ['#233039', '#29363d', '#1c3035'][Math.abs(i + j) % 3]
        c.fillRect(x(i), z(j), 13 * zoom, 16 * zoom)
      }
    const coast = [
      [300, -310],
      [74, -310],
      [74, -167],
      [61, -128],
      [68, -76],
      [64, -22],
      [74, 36],
      [69, 154],
      [65, 290],
      [300, 290],
    ]
    line(coast, '#27655e', 9)
    c.fillStyle = '#134360'
    c.fill()
    for (let r of city.roads) {
      const load = s.loads[r.id] || 0
      line(r.points, '#101b20', r.lanes * 2 + 4)
      line(
        r.points,
        s.closed.includes(r.id)
          ? '#fa5350'
          : load > 0.55
            ? '#f35955'
            : traffic
              ? load > 0.26
                ? '#f7af48'
                : '#27b492'
              : '#556267',
        r.lanes * 1.7 + 1.4,
      )
    }
    for (const path of s.routes) {
      c.shadowColor = '#18f4fe'
      c.shadowBlur = 9
      line(path, '#1bf8f4', large ? 5 : 4)
      c.shadowBlur = 0
    }
    if (large) {
      c.font = 'bold 11px Inter, sans-serif'
      c.fillStyle = 'white'
      for (const [id, [a, b]] of Object.entries(city.nodes)) {
        c.fillText(id, x(a) + 5, z(b) - 7)
      }
      for (let car of s.cars) {
        c.fillStyle = car.speed < 1 ? '#ff9f65' : '#fff'
        c.fillRect(x(car.x) - 1, z(car.z) - 1, 3, 3)
      }
    }
    const hx = x(34),
      hy = z(-142)
    c.fillStyle = '#ed394c'
    c.strokeStyle = 'white'
    c.lineWidth = 1.5
    c.beginPath()
    c.roundRect(hx - 11, hy - 11, 22, 22, 4)
    c.fill()
    c.stroke()
    c.fillStyle = 'white'
    c.fillRect(hx - 7, hy - 2.1, 14, 4.2)
    c.fillRect(hx - 2.1, hy - 7, 4.2, 14)
    for (const v of s.cars.filter((a) => a.unit)) {
      c.save()
      c.translate(x(v.x), z(v.z))
      c.rotate(-v.yaw)
      c.fillStyle = '#0bf5fd40'
      c.beginPath()
      c.arc(0, 0, 16, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#0c1826'
      c.lineWidth = 2
      c.fillStyle = 'white'
      const shape = new Path2D('M0 -12 L9 9 L0 5 L-9 9 Z')
      c.stroke(shape)
      c.fill(shape)
      c.restore()
    }
    const p = live.perf.position
    if (p) {
      c.strokeStyle = '#a3e8fe'
      c.beginPath()
      c.arc(x(p.x), z(p.z), 4, 0, 7)
      c.stroke()
    }
  }, [city, s])
  return (
    <canvas
      aria-label="City map"
      width={w * 2}
      height={h * 2}
      ref={ref}
      onClick={(e) => {
        if (!large) return set({ panel: 'Map' })
        const rect = ref.current.getBoundingClientRect()
        const a = (((e.clientX - rect.left) / rect.width) * w - ox) / zoom,
          b = (((e.clientY - rect.top) / rect.height) * h - oy) / zoom
        set({ aim: [a, b], camera: 5, panel: '' })
        live.reset = true
      }}
    />
  )
}
