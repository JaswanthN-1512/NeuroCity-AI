import { create } from 'zustand'
export const useGame = create((set) => ({ online: false, state: null, set }))
export const set = useGame.setState
export const live = { current: null, prev: null, time: 0, keys: {}, perf: {} }
let retry
export function connect() {
  const socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/simulation',
  )
  socket.onmessage = (e) => {
    const state = JSON.parse(e.data)
    if (state.pong) {
      live.rtt = Math.round(performance.now() - state.pong)
      return
    }
    if ((!useGame.getState().city || live.mapVersion !== state.mapVersion) && !live.loading) {
      live.loading = true
      api('city')
        .then((city) => {
          live.mapVersion = state.mapVersion
          set({ city })
        })
        .catch((e) => notice(e.message))
        .finally(() => (live.loading = false))
    }
    live.prev = live.current
    live.current = state
    live.time = performance.now()
    set({ online: true, state })
  }
  const ping = setInterval(() => {
    if (socket.readyState === 1) socket.send(JSON.stringify({ ping: performance.now() }))
  }, 4000)
  socket.onclose = () => {
    live.mapVersion = null
    clearInterval(ping)
    set({ online: false })
    retry = setTimeout(connect, 1300)
  }
  return () => {
    clearInterval(ping)
    clearTimeout(retry)
    socket.onclose = null
    socket.close()
  }
}

export const defaults = {
  height: 720,
  auto: false,
  shadows: false,
  rain: true,
  sensitivity: 1,
  music: 0.4,
  master: 0.35,
  environment: 0.5,
  vehicles: 0.4,
  voice: 0,
  ui: 0.4,
}
export const pref = () => {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('neuro-prefs') || '{}') }
  } catch {
    return defaults
  }
}
set({
  panel: '',
  camera: 0,
  selected: 1,
  toast: '',
  settings: pref(),
  road: 'D2-D3',
  node: 'D2',
  aim: null,
  ready: false,
})
export const cameras = ['Aerial', 'Isometric', 'Street', 'Follow', 'First person', 'Free', 'Cinematic']
let timer
export function notice(toast) {
  set({ toast })
  clearTimeout(timer)
  timer = setTimeout(() => set({ toast: '' }), 3400)
}
export async function api(path, data) {
  const response = await fetch(
    '/api/' + path,
    data == null
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) },
  )
  const json = await response.json()
  if (!response.ok) throw Error(typeof json.detail === 'string' ? json.detail : 'Check your selection')
  return json
}
export async function act(action, value, key = '') {
  try {
    const response = await api('command', { action, value, key, uid: crypto.randomUUID() })
    if (response.message) notice(response.message)
    return response
  } catch (e) {
    notice(e.message)
    return null
  }
}
export function focus(id = 1, mode = 3) {
  set({ camera: mode, selected: id, aim: null, panel: '' })
  live.reset = true
}
export async function rescue() {
  const s = live.current
  if (!['ready', 'running'].includes(s.status)) return set({ panel: 'Traffic' })
  if (s.goal !== 'rescue') return act('intervene')
  if (s.status === 'ready') {
    if (!(await act('dispatch'))) return
    focus(s.cars.find((c) => c.unit)?.id)
  } else {
    await act('priority', !s.priority)
  }
}
