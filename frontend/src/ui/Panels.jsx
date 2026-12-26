import { useGame, act, set, live } from '../store'
import {
  X,
  ChevronLeft,
  Play,
  Gamepad2,
  Map,
  Waypoints,
  ChartColumn,
  Settings2,
  TrafficCone,
  Save,
  Trophy,
  CloudRain,
  Ambulance,
  Camera,
  AudioLines,
} from 'lucide-react'
import { Brand } from './Hud'
import {
  open,
  start,
  Missions,
  Dispatch,
  Saves,
  Environment,
  CityMap,
  Cameras,
  Traffic,
  Sandbox,
  Toggle,
  Slider,
  Go,
  Select,
} from './Controls'
import { Agents, Assistant, Analytics, Achievements, Performance } from './Intelligence'
import { useLocation, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { musicFile } from '../engine/audio'

export const bindings = {
  up: 'w',
  left: 'a',
  down: 's',
  right: 'd',
  interact: 'e',
  map: 'm',
  traffic: 't',
  camera: 'c',
  voice: 'v',
  agents: 'tab',
  pause: ' ',
  reset: 'r',
  follow: 'f',
}
function Settings() {
  const { state: s, settings: p } = useGame()
  function patch(values) {
    const settings = { ...useGame.getState().settings, ...values }
    localStorage.setItem('neuro-prefs', JSON.stringify(settings))
    set({ settings })
  }
  const bind = (key) => ({ value: p[key], onChange: (v) => patch({ [key]: v }) })
  return (
    <>
      <small>Graphics and simulation</small>
      <div className="flex">
        {['Low', 'Medium', 'High'].map((a, i) => (
          <button
            className="row"
            key={a}
            onClick={() => {
              patch({ height: [720, 900, 1080][i], shadows: i > 0, reflections: i > 0, rain: true })
              act('density', [20, 40, 60][i])
              act('people', [5, 15, 25][i])
            }}
          >
            {a}
          </button>
        ))}
      </div>
      <Select
        label="Resolution cap"
        items={[
          [540, '540p'],
          [720, '720p'],
          [900, '900p'],
          [1080, '1080p'],
        ]}
        value={p.height}
        onChange={(v) => patch({ height: Number(v) })}
      />
      <Toggle label="Automatic scaling" {...bind('auto')} />
      <Toggle label="Building shadows" {...bind('shadows')} />
      <Toggle label="Rain particles" {...bind('rain')} />
      <Toggle
        label="Light reflections"
        value={p.reflections !== false}
        onChange={(v) => patch({ reflections: v })}
      />
      <Slider
        label="Vehicles"
        min={10}
        max={100}
        step={1}
        value={s.density}
        onChange={(v) => act('density', v)}
      />
      <Slider
        label="Pedestrians"
        max={40}
        step={1}
        value={s.people}
        onChange={(v) => act('people', v)}
      />
      <Slider label="Camera" min={0.25} max={2} {...bind('sensitivity')} />
      <Toggle label="Reduce flashing" {...bind('reduced')} />
      <Go to="Performance" />
      <Go to="Environment">Weather and time</Go>
      <small>Audio</small>
      {['master', 'music', 'environment', 'vehicles', 'voice', 'ui'].map((k) => (
        <Slider
          key={k}
          label={k === 'ui' ? 'Interface' : k[0].toUpperCase() + k.slice(1)}
          {...bind(k)}
        />
      ))}
      <label className="section">
        Local music file
        <input type="file" accept="audio/*" onChange={(e) => musicFile(e.target.files[0])} />
      </label>
      <Go to="Controls">Keyboard bindings</Go>
    </>
  )
}
function Menu() {
  const { state: s } = useGame()
  const buttons = [
    [Gamepad2, 'Missions'],
    [Ambulance, 'Dispatch'],
    [TrafficCone, 'Traffic'],
    [Map, 'Map'],
    [Waypoints, 'Agents'],
    [AudioLines, 'Assistant'],
    [ChartColumn, 'Analytics'],
    [Camera, 'Cameras'],
    [CloudRain, 'Environment'],
    [Trophy, 'Achievements'],
    [Save, 'Saves'],
    [Settings2, 'Settings'],
  ]
  return (
    <>
      <small>
        {s.mode} · {s.weather}
      </small>
      <button
        className="cta"
        onClick={() => {
          if (s.paused) act('pause', false)
          open('')
        }}
      >
        <Play size={17} />
        Continue game
      </button>
      <button className="row" onClick={() => start('Emergency')}>
        New game · Golden Hour
      </button>
      <div className="grid">
        {buttons.map(([Icon, name]) => (
          <button key={name} className="row" onClick={() => open(name)}>
            <Icon size={17} />
            {name}
          </button>
        ))}
      </div>
      {s.mode === 'Sandbox' && <Go to="Sandbox">Construction tools</Go>}
      <small>Start a new session</small>
      <div className="grid">
        {[
          'Free Exploration',
          'City Management',
          'Traffic Management',
          'AI Autopilot',
          'Sandbox',
          'Challenge',
        ].map((name) => (
          <button
            className="row"
            key={name}
            onClick={async () => {
              await start(name)
              if (
                name === 'Sandbox' ||
                name === 'Challenge' ||
                name === 'AI Autopilot' ||
                name.includes('Management')
              )
                open(
                  name === 'Sandbox'
                    ? name
                    : name === 'Challenge'
                      ? 'Missions'
                      : name === 'AI Autopilot'
                        ? 'Agents'
                        : 'Traffic',
                )
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <Go to="Controls">Help and controls</Go>
    </>
  )
}
function Controls() {
  const p = useGame((t) => t.settings)
  const keys = { ...bindings, ...p.keys }
  function change(next) {
    const settings = { ...p, keys: next }
    localStorage.setItem('neuro-prefs', JSON.stringify(settings))
    set({ settings })
  }
  return (
    <>
      <p>
        Use drag to rotate, scroll to zoom, and click a vehicle to follow. Click a building to inspect
        it. Click a road to control its closest junction.
      </p>
      <p>
        Reroute traffic to start the rescue. Use Dispatch to pick an alternative or Traffic to hold a
        green light. Manual holds override emergency requests.
      </p>
      <p>
        1 / 2 / 3 change speed. Escape opens or closes the menu. Select a binding below and press a
        replacement key.
      </p>
      {Object.entries(keys).map(([a, k]) => (
        <label key={a} className="field">
          {a}
          <input
            className="bind"
            readOnly
            value={k === ' ' ? 'Space' : k.toUpperCase()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') return
              e.preventDefault()
              e.stopPropagation()
              const key = e.key.toLowerCase()
              if (key !== 'tab' && !/^[a-z ]$/.test(key)) return
              const old = Object.keys(keys).find((t) => keys[t] === key)
              if (old) keys[old] = k
              change({ ...keys, [a]: key })
              e.target.blur()
            }}
          />
        </label>
      ))}
      <button className="row" onClick={() => change(bindings)}>
        Restore defaults
      </button>
    </>
  )
}
const pages = {
  Menu,
  Missions,
  Dispatch,
  Saves,
  Environment,
  Map: CityMap,
  Cameras,
  Traffic,
  Sandbox,
  Agents,
  Assistant,
  Analytics,
  Achievements,
  Performance,
  Controls,
  Settings,
}
export function Panels() {
  const panel = useGame((s) => s.panel)
  const navigate = useNavigate(),
    loc = useLocation()
  useEffect(() => {
    const key = loc.pathname.slice(1)
    if (key && pages[key]) open(key)
  }, [])
  useEffect(() => {
    navigate('/' + panel, { replace: true })
  }, [panel])
  const Content = pages[panel]
  if (!Content) return null
  return (
    <div
      className={'shade ' + (panel === 'Menu' ? 'menuShade' : '')}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) open('')
      }}
    >
      <section
        role="dialog"
        aria-label={panel}
        className={'panel drawer ' + (panel === 'Map' ? 'wide' : '')}
        key={panel}
      >
        <header>
          {panel !== 'Menu' ? (
            <>
              <button aria-label="Back to menu" onClick={() => open('Menu')}>
                <ChevronLeft />
              </button>
              <h2>{panel}</h2>
            </>
          ) : (
            <Brand />
          )}
          <button aria-label="Close" onClick={() => open('')}>
            <X size={20} />
          </button>
        </header>
        <Content />
      </section>
    </div>
  )
}
