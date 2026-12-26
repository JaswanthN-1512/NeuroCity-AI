// Local Web Audio effects only. Never open a microphone or start playback on load.
import { live, useGame } from '../store'
let ctx, master, traffic, outside, horn, environment, siren, engine, pan, timer, last, player
function connect(node, destination, volume = 1) {
  const gain = ctx.createGain()
  gain.gain.value = volume
  node.connect(gain).connect(destination)
  return gain
}
function tone(hz, dest, gain, type = 'sine') {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = hz
  connect(o, dest, gain)
  o.start()
  return o
}
function noise(hz, volume) {
  const source = ctx.createBufferSource(),
    buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  source.buffer = buffer
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = hz
  source.connect(filter)
  source.start()
  return connect(filter, outside, volume)
}
function cue(hz, end, duration, level = 0.09, dest = master) {
  const g = ctx.createGain(),
    now = ctx.currentTime
  const o = tone(hz, g, 1)
  o.frequency.exponentialRampToValueAtTime(end, now + duration)
  g.gain.value = level
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  g.connect(dest)
  o.stop(now + duration)
}
export function musicFile(file) {
  if (!file) return
  if (player) {
    player.pause()
    URL.revokeObjectURL(player.src)
  }
  player = new Audio(URL.createObjectURL(file))
  player.loop = true
  const p = useGame.getState().settings
  player.volume = p.music * p.master
  player.play()
}
function update() {
  const { state: s, settings: p } = useGame.getState()
  if (!s) return
  const t = ctx.currentTime,
    pos = live.perf.position
  if (player) player.volume = p.music * p.master
  master.gain.setTargetAtTime(p.master, t, 0.07)
  traffic.gain.setTargetAtTime(s.paused ? 0 : p.vehicles, t, 0.16)
  outside.gain.setTargetAtTime(s.paused ? 0 : p.environment, t, 0.2)
  environment.gain.setTargetAtTime(
    s.weather === 'Heavy rain' ? 0.4 : s.weather === 'Light rain' ? 0.18 : 0,
    t,
    0.5,
  )
  horn.gain.setTargetAtTime(
    (0.08 + 0.04 * Math.sin(t * 1.1)) * Math.min(1, Math.max(0.2, ((pos?.x || 0) + 55) / 100)),
    t,
    0.25,
  )
  engine.frequency.setTargetAtTime(48 + s.metrics.speed, t, 0.3)
  const v = s.cars.find((a) => a.unit && !a.arrived)
  pan.gain.setTargetAtTime(
    v && pos && s.status === 'running' ? 0.08 / (1 + Math.hypot(pos.x - v.x, pos.z - v.z) / 32) : 0,
    t,
    0.12,
  )
  siren.frequency.setTargetAtTime(
    v?.type === 'Police'
      ? 720 + 185 * Math.sin(t * 14)
      : v?.type === 'Fire engine'
        ? 485 + 130 * Math.sin(t * 3)
        : 695 + 205 * Math.sin(t * 5.7),
    t,
    0.06,
  )
  if (last !== s.status) {
    if (s.status === 'success') cue(490, 1180, 0.52, 0.25 * p.ui)
    else if (s.status === 'failed') cue(290, 80, 0.68, 0.23 * p.ui)
    else if (s.status === 'running') cue(420, 760, 0.22, 0.16 * p.ui)
    last = s.status
  }
  if (s.metrics.stopped > 16 && Math.random() < 0.009) cue(314, 310, 0.35, 0.04, traffic)
}
function enable(e) {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    traffic = ctx.createGain()
    traffic.connect(master)
    outside = ctx.createGain()
    outside.connect(master)
    environment = noise(4100, 0)
    horn = noise(570, 0.08)
    noise(172, 0.14)
    engine = tone(46, traffic, 0.044, 'triangle')
    pan = ctx.createGain()
    pan.gain.value = 0
    pan.connect(traffic)
    siren = tone(640, pan, 1)
    timer = setInterval(update, 125)
    update()
  }
  if (ctx.state === 'suspended') ctx.resume()
  if (e.target.closest?.('button')) cue(660, 450, 0.065, useGame.getState().settings.ui * 0.085)
}
export function audio() {
  window.addEventListener('pointerdown', enable)
  window.addEventListener('keydown', enable)
  return () => {
    window.removeEventListener('pointerdown', enable)
    window.removeEventListener('keydown', enable)
    clearInterval(timer)
    ctx?.close()
    ctx = null
  }
}
