import { Panels, bindings } from './ui/Panels'
import { audio } from './engine/audio'
import Result from './ui/Result'
import { useEffect } from 'react'
import { connect, useGame, set, rescue, act, focus, live } from './store'
import Scene from './engine/Scene'
import { HUD, Brand } from './ui/Hud'
import './style.css'

function controls(e) {
  const { state: s, camera, panel, selected } = useGame.getState()
  if (!s) return
  if (e.key === 'Escape' && e.type === 'keydown') {
    set({ panel: panel ? '' : 'Menu' })
    return
  }
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return
  const input = e.key.toLowerCase()
  const keys = { ...bindings, ...useGame.getState().settings.keys }
  const action = Object.keys(keys).find((key) => keys[key] === input)
  const k = bindings[action] || (['1', '2', '3'].includes(input) ? input : 'unbound')
  if (e.type === 'keyup') {
    live.keys[k] = false
    return
  }
  if (k === 'tab' || k === ' ') e.preventDefault()
  if (e.repeat) return
  if ('wasd'.includes(k) && !panel) live.keys[k] = true
  const panels = { m: 'Map', v: 'Assistant', t: 'Traffic', tab: 'Agents' }
  if (panels[k]) set({ panel: panel === panels[k] ? '' : panels[k] })
  if (panel) return
  if (k === ' ') act('pause', !s.paused)
  if (k === 'e') rescue()
  if (k === 'r') focus(1, 0)
  if (k === 'f') focus(selected)
  if (k === 'c') focus(selected, (camera + 1) % 7)
  if (['1', '2', '3'].includes(k)) act('speed', 2 ** (Number(k) - 1))
}
export default function App() {
  useEffect(connect, [])
  useEffect(audio, [])
  useEffect(() => {
    for (const key of ['keydown', 'keyup']) window.addEventListener(key, controls)
    window.onblur = () => (live.keys = {})
    return () => {
      for (const key of ['keydown', 'keyup']) window.removeEventListener(key, controls)
    }
  }, [])
  const { ready, state, error, online, toast, panel } = useGame()
  return (
    <div className="game">
      <Scene />
      {state && ready ? (
        <>
          <HUD />
          <Result />
          <Panels />
          {toast && panel && <div className="glass toast">{toast}</div>}
        </>
      ) : (
        <div className="loading">
          <Brand />
          <progress value={state?.cars ? 70 : 15} max="100" />
          {online ? 'Preparing Marina Beach…' : 'Connecting to the local simulation…'}
        </div>
      )}
      {error && (
        <div className="loading">
          {error}
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      )}
    </div>
  )
}
