import { useEffect, useState } from 'react'
import { set, act, api, notice, useGame, focus, cameras, live } from '../store'
import { MapView } from './Map'
import { fmtTime } from './Hud'
import { ChevronRight, RotateCcw, Lock, Trash2 } from 'lucide-react'
import { restart } from './Result'

export const open = (panel) => {
  live.keys = {}
  set({ panel })
}
export function useData(path, interval = 0) {
  const [data, update] = useState(null)
  useEffect(() => {
    let mounted = true
    const get = () =>
      api(path)
        .then((v) => mounted && update(v))
        .catch((e) => {
          if (mounted) notice(e.message)
        })
    get()
    const handle = interval && setInterval(get, interval)
    return () => {
      mounted = false
      clearInterval(handle)
    }
  }, [path, interval])
  return data
}
export function Select({ label, items, value, onChange }) {
  return (
    <label className="field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((a) =>
          Array.isArray(a) ? (
            <option key={a[0]} value={a[0]}>
              {a[1]}
            </option>
          ) : (
            <option key={a}>{a}</option>
          ),
        )}
      </select>
    </label>
  )
}
export function Toggle({ label, value, onChange }) {
  return (
    <button
      className="field toggle"
      role="switch"
      aria-checked={!!value}
      onClick={() => onChange(!value)}
    >
      {label}
      <i />
    </button>
  )
}
export function Slider({ label, min = 0, max = 1, step = 0.05, value, onChange }) {
  return (
    <label className="field">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {step === 1 ? value : Math.round(value * 100) + '%'}
    </label>
  )
}
export function Go({ to, children }) {
  return (
    <button className="row nav" onClick={() => open(to)}>
      {children || to}
      <ChevronRight size={17} />
    </button>
  )
}
export async function start(mode, mission = 1, difficulty = 'Beginner', seed = 42) {
  if (await act('new', { mode, mission, difficulty, seed })) {
    focus(1, 0)
    notice(mode + ' · Session started')
  }
}
export function Missions() {
  const s = useGame((v) => v.state),
    data = useData('missions')
  const [difficulty, choose] = useState(s.difficulty),
    [challenge, lock] = useState(s.mode === 'Challenge')
  return (
    <>
      <Select
        label="Difficulty"
        items={['Beginner', 'Intermediate', 'Advanced', 'Expert']}
        value={difficulty}
        onChange={choose}
      />
      <Toggle label="Challenge progression" value={challenge} onChange={lock} />
      <p>
        {challenge ? 'Win to unlock the next challenge.' : 'Practice any mission in Emergency mode.'}
      </p>
      {data?.map((m) => (
        <button
          key={m.id}
          className="row nav"
          disabled={challenge && m.id > s.unlocked}
          onClick={() => start(challenge ? 'Challenge' : 'Emergency', m.id, difficulty)}
        >
          <small>{String(m.id).padStart(2, '0')}</small>
          <span>
            {m.title}
            <em>{m.objective}</em>
          </span>
          {challenge && m.id > s.unlocked ? <Lock size={16} /> : <ChevronRight size={17} />}
        </button>
      ))}
    </>
  )
}
export function Dispatch() {
  const s = useGame((v) => v.state),
    paths = useData('navigation/alternatives', 2400)
  const [destination, dest] = useState('D4'),
    [unit, select] = useState('Ambulance')
  const city = useGame((v) => v.city)
  const free = !['Emergency', 'Challenge'].includes(s.mode)
  return (
    <>
      <small>
        {s.difficulty} · {s.title}
      </small>
      <h2>{s.objective}</h2>
      {free && (
        <>
          <Select
            label="Service"
            items={['Ambulance', 'Fire engine', 'Police']}
            value={unit}
            onChange={select}
          />
          <Select
            label="Incident at"
            value={destination}
            onChange={dest}
            items={Object.keys(city.nodes)}
          />
          <button className="cta" onClick={() => act('incident', unit, destination)}>
            Dispatch response
          </button>
        </>
      )}
      {!free && (
        <>
          <p>
            {fmtTime(Math.ceil(s.limit - s.elapsed))} remaining · {s.weather} · {s.faults.length}{' '}
            circuits offline
          </p>
          <button
            className="cta"
            onClick={async () => {
              if (await act('intervene')) open('')
            }}
          >
            {s.prompt}
          </button>
          {s.status === 'ready' && (
            <button
              className="row"
              onClick={async () => {
                await act('start')
                open('')
              }}
            >
              Start with manual signals
            </button>
          )}
        </>
      )}
      {s.cars
        .filter((v) => v.unit)
        .map((v) => (
          <button key={v.id} className="row nav" onClick={() => focus(v.id)}>
            {v.type} #{v.id}
            <em>
              {v.state} · {Math.round(v.speed * 3.6)} km/h
            </em>
          </button>
        ))}
      {s.routes.length > 0 && (
        <>
          <Toggle label="Emergency priority" value={s.priority} onChange={(v) => act('priority', v)} />
          <small>Alternative routes · lead vehicle</small>
          {paths?.length === 0 && <p>No clear route. Reopen roads in Traffic.</p>}
          {paths?.map((r, i) => (
            <button key={r.path.join()} className="row nav" onClick={() => act('route', i)}>
              {r.path.join(' → ')}
              <em>{r.seconds}s</em>
            </button>
          ))}
        </>
      )}
      <Go to="Traffic" />
      <button className="row" onClick={restart}>
        <RotateCcw size={16} />
        Restart mission
      </button>
    </>
  )
}
export function Saves() {
  const [list, update] = useState([]),
    [pending, confirm] = useState('')
  async function reload() {
    try {
      update(await api('game/saves'))
    } catch (e) {
      notice(e.message)
    }
  }
  useEffect(() => {
    reload()
  }, [])
  return (
    <>
      {['Slot 1', 'Slot 2', 'Slot 3', 'Auto', 'Recovery'].map((name) => {
        const file = list.find((a) => a.slot === name)
        return (
          <div className="section" key={name}>
            <strong>{name}</strong>
            <em>{file ? new Date(file.updated + 'Z').toLocaleString() : 'Empty'}</em>
            <div className="flex">
              {name.startsWith('Slot') && (
                <button
                  className="row"
                  onClick={async () => {
                    await act('save', null, name)
                    reload()
                  }}
                >
                  {file ? 'Overwrite' : 'Save'}
                </button>
              )}
              {file && (
                <>
                  <button
                    className="row"
                    onClick={async () => {
                      if (await act('load', null, name)) focus(1, 0)
                    }}
                  >
                    Load
                  </button>
                  <button
                    className="row"
                    onClick={async () => {
                      if (pending === name) {
                        await act('delete', 'confirm', name)
                        confirm('')
                        reload()
                      } else confirm(name)
                    }}
                  >
                    {pending === name ? 'Confirm delete' : <Trash2 size={15} />}
                  </button>
                </>
              )}
            </div>
          </div>
        )
      })}
    </>
  )
}
export function Environment() {
  const s = useGame((v) => v.state)
  return (
    <>
      <Select
        label="Weather"
        items={['Clear', 'Cloudy', 'Light rain', 'Heavy rain', 'Fog']}
        value={s.weather}
        onChange={(v) => act('weather', v)}
      />
      <label className="field">
        Local time
        <input
          type="time"
          value={fmtTime(s.minute)}
          onChange={(e) => {
            const [h, m] = e.target.value.split(':')
            if (m) act('time', Number(h) * 60 + Number(m))
          }}
        />
      </label>
      <div className="grid">
        {['Sunrise', 'Morning', 'Afternoon', 'Sunset', 'Night', 'Midnight'].map((label, i) => (
          <button
            key={label}
            className="row"
            onClick={() => act('time', [375, 535, 810, 1065, 1260, 0][i])}
          >
            {label}
          </button>
        ))}
      </div>
      <Select
        label="Simulation speed"
        items={[
          [1, '1×'],
          [2, '2×'],
          [4, '4×'],
        ]}
        value={s.speed}
        onChange={(v) => act('speed', Number(v))}
      />
      <Toggle label="Dim street lighting" value={s.economy} onChange={(v) => act('economy', v)} />
      <p>Heavy rain reduces vehicle speeds to 61% of normal. Fog reduces visibility and speeds.</p>
    </>
  )
}
export function CityMap() {
  const s = useGame((v) => v.state)
  const districts = [
    'Marina Beach',
    'Mylapore',
    'T. Nagar',
    'Taramani IT Park',
    'Hospital District',
    'Guindy',
    'Central Station',
    'City Centre',
  ]
  const coords = [
    [9, -25],
    [-51, 71],
    [-121, 6],
    [-187, -106],
    [21, -142],
    [-206, 80],
    [-137, -177],
    [-85, -78],
  ]
  return (
    <>
      <div className="bigmap">
        <MapView large traffic />
      </div>
      <p>
        Select a location to move the camera. Red indicates closures or heavy use. Orange marks rising
        traffic.
      </p>
      <div className="grid">
        {districts.map((d, i) => (
          <button
            className="row"
            key={i}
            disabled={s.mode === 'Challenge' && i > s.unlocked}
            onClick={() => {
              set({ camera: 5, aim: coords[i], district: d, panel: '' })
              live.reset = true
            }}
          >
            {d}
          </button>
        ))}
      </div>
    </>
  )
}
export function Cameras() {
  const { state: s, selected, camera } = useGame()
  return (
    <>
      <Select
        label="Selected vehicle"
        items={s.cars.map((v) => [v.id, v.type + ' #' + v.id])}
        value={selected}
        onChange={(v) => set({ selected: Number(v) })}
      />
      {cameras.map((a, i) => (
        <button
          className={'row ' + (i === camera ? 'chosen' : '')}
          key={a}
          onClick={() => focus(selected, i)}
        >
          {a}
        </button>
      ))}
      <button
        className="row"
        onClick={() => {
          set({ camera: 5, aim: [32, -145], panel: '' })
          live.reset = true
        }}
      >
        Focus hospital
      </button>
    </>
  )
}
export function Traffic() {
  const { state: s, city, node, road } = useGame()
  const r = city.roads.find((r) => r.id === road) || city.roads[0],
    sig = s.signals[node] || s.signals.D2,
    closed = s.closed.includes(r.id)
  return (
    <>
      <div className="numbers">
        <div>
          <strong>{s.metrics.congestion}%</strong>Stopped
        </div>
        <div>
          <strong>{s.metrics.speed}</strong>km/h
        </div>
        <div>
          <strong>{s.metrics.throughput}</strong>Crossings
        </div>
      </div>
      <Select
        label="Signal policy"
        value={s.policy}
        items={['Fixed', 'Adaptive', 'AI']}
        onChange={(v) => act('policy', v)}
      />
      <Select
        label="Junction"
        value={node}
        items={Object.keys(city.nodes)}
        onChange={(node) => set({ node })}
      />
      <p>
        {sig.axis} · {sig.phase.toUpperCase()} · {sig.duration}s green target
        <br />
        North–south queue {sig.queues.NS} · East–west queue {sig.queues.EW}
      </p>
      <div className="flex">
        {['Auto', 'NS', 'EW'].map((value, i) => (
          <button
            className={'row ' + (sig.manual === value ? 'chosen' : '')}
            key={value}
            onClick={() => act('signal', value, node)}
          >
            {['Auto', 'Hold N–S', 'Hold E–W'][i]}
          </button>
        ))}
      </div>
      <small>Road network · ₹{s.budget} available</small>
      <Select
        label="Road"
        value={r.id}
        items={city.roads.map((r) => [r.id, r.id + ' · ' + r.name])}
        onChange={(road) => set({ road })}
      />
      <p>
        {r.kind} · {Math.round(r.length)} m · {Math.round((s.loads[r.id] || 0) * 100)}% capacity
      </p>
      <div className="flex">
        <button className="row" onClick={() => act('closure', !closed, r.id)}>
          {closed ? 'Reopen' : 'Close road'}
        </button>
        <button
          disabled={s.upgrades.includes(r.id) || s.budget < 300}
          className="row"
          onClick={() => act('upgrade', null, r.id)}
        >
          {s.upgrades.includes(r.id) ? 'Upgraded' : 'Upgrade ₹300'}
        </button>
      </div>
      <Toggle label="Bus departures" value={s.transit} onChange={(v) => act('transit', v)} />
      <Go to="Map">Congestion heatmap</Go>
      <Go to="Dispatch">Emergency services</Go>
      <Go to="Analytics" />
    </>
  )
}
export function Sandbox() {
  const { state: s, city } = useGame(),
    [form, change] = useState({
      anchor: 'C0',
      direction: 'South',
      type: 'Two lane',
      kind: 'road',
      name: 'Apartments',
      floors: 5,
    }),
    [kind, pick] = useState('Auto')
  const bind = (k) => ({ value: form[k], onChange: (v) => change({ ...form, [k]: v }) })
  return (
    <>
      <small>Development belt · {city.additions.length} additions</small>
      <p>
        Extend outward from the western A junctions or southern row 0. For a flyover, head south from row
        0. Branch off any new X junction. Each road adds a connected intersection.
      </p>
      <Select label="Place" items={['road', 'building']} {...bind('kind')} />
      <Select label="Anchor" items={Object.keys(city.nodes)} {...bind('anchor')} />
      <Select label="Direction" items={['South', 'West', 'North', 'East']} {...bind('direction')} />
      {form.kind === 'road' ? (
        <Select
          label="Type"
          items={[
            'Two lane',
            'Four lane',
            'One way',
            'Service',
            'Highway',
            'Divided',
            'Roundabout',
            'Flyover',
          ]}
          {...bind('type')}
        />
      ) : (
        <>
          <Select
            label="Type"
            items={[
              'Apartments',
              'Mall',
              'IT park',
              'Police station',
              'Fire station',
              'School',
              'Hotel',
            ]}
            {...bind('name')}
          />
          <Slider label="Floors" min={1} max={18} step={1} {...bind('floors')} />
        </>
      )}
      <button
        className="cta"
        onClick={async () => {
          if (await act('build', form)) {
            set({ camera: 1, aim: city.nodes[form.anchor] })
            live.reset = true
          }
        }}
      >
        Build {form.kind}
      </button>
      <div className="flex">
        {['undo', 'redo', 'remove'].map((a, i) => (
          <button
            key={a}
            className="row"
            disabled={![s.canUndo, s.canRedo, city.additions.length][i]}
            onClick={() => act(a)}
          >
            {['Undo', 'Redo', 'Remove last'][i]}
          </button>
        ))}
      </div>
      <Select
        label="Vehicle"
        items={['Sedan', 'Hatchback', 'Van', 'Auto', 'Motorcycle', 'Bus', 'Truck', 'SUV']}
        value={kind}
        onChange={pick}
      />
      <button className="row" onClick={() => act('spawn', kind)}>
        Add vehicle
      </button>
      <Go to="Dispatch">Create incident</Go>
      <Go to="Settings">Population and traffic</Go>
      <Go to="Saves" />
    </>
  )
}
