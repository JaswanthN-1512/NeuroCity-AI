import { useGame, act, set, rescue, live, cameras, focus } from '../store'
import {
  Ambulance,
  Navigation2,
  CloudRain,
  Cloud,
  Sun,
  CloudFog,
  Pause,
  Play,
  MapPin,
  HeartPulse,
  Star,
  Timer,
  Expand,
  Route,
  Camera,
  Waypoints,
  Check,
  Menu,
  ChevronRight,
  AudioLines,
  TrafficCone as Cone,
  Split,
  TriangleAlert,
} from 'lucide-react'
import { MapView } from './Map'
export const fmtTime = (s) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')
export function Brand() {
  return (
    <div className="brand">
      <svg
        width="43"
        height="37"
        viewBox="0 0 47 40"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M2 35h43M4 30V20h6v10m4 0V12l6-4v22m4 0V4l6 4v22m4 0V16h5v14m3 0v-8h2v8M24 4V1" />
      </svg>
      <strong>
        NeuroCity <b>AI</b>
      </strong>
    </div>
  )
}
export function Tool({ icon: Icon, label, onClick, active }) {
  return (
    <button
      className={'tool ' + (active ? 'active' : '')}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon size={21} />
    </button>
  )
}
export function HUD() {
  const { state: s, panel, toast, online, camera, selected, settings, district } = useGame()
  const ready = s.status === 'ready',
    emergency = Boolean(s.routes.length),
    mission = ready || s.status === 'running'
  const open = (panel) => set({ panel })
  const Weather = { Clear: Sun, Cloudy: Cloud, Fog: CloudFog }[s.weather] || CloudRain
  const title = s.objective || 'Clear the hospital route'
  const prompt = ready ? 'Reroute Traffic' : s.priority ? 'Release Priority' : 'Enable Priority'
  const player = s.cars.find((v) => v.id === selected)
  const challenge = mission && s.goal && s.goal !== 'rescue'
  const action = () => (challenge ? act('intervene') : mission ? rescue() : open('Traffic'))
  if (['success', 'failed'].includes(s.status)) return null
  return (
    <div className="hud">
      <div className="topleft">
        <button className="logo glass" onClick={() => open('Menu')} aria-label="Game menu">
          <Brand />
          <Menu size={18} />
        </button>
        {mission && (
          <button className="objective glass" onClick={() => open('Dispatch')}>
            <div className="task">
              <span className="alarm">
                {emergency ? <Ambulance size={24} /> : <TriangleAlert size={23} />}
              </span>
              {title}
            </div>
            <div className="target">
              {ready ? <i /> : <Check size={16} />}{' '}
              {ready
                ? challenge
                  ? s.prompt
                  : 'Reroute traffic'
                : s.priority
                  ? 'Emergency priority active'
                  : s.prompt || 'Monitor the rescue'}
              <ChevronRight size={15} />
            </div>
          </button>
        )}
      </div>
      <div className="weather glass">
        <button onClick={() => open('Environment')} title="Weather and time">
          <Weather size={19} className="aqua" />
          {fmtTime(s.minute)}
        </button>
        <span />
        <button className="place" onClick={() => open('Map')}>
          <MapPin size={16} />
          {district || 'Marina Beach'}
        </button>
        <span />
        <button onClick={() => act('speed', s.speed === 4 ? 1 : s.speed * 2)} title="Simulation speed">
          {s.speed}×
        </button>
      </div>
      <div className="topright">
        <button className="vitals glass" onClick={() => open('Analytics')} title="City health and score">
          <HeartPulse color="#5ce9b0" size={18} />
          {100 - Math.round(s.metrics.congestion * 0.38)}
          <span />
          <Star color="#ffc572" fill="#ffc572" size={16} />
          {s.xp || 0}
        </button>
        <button
          className="pause glass"
          onClick={() => act('pause', !s.paused)}
          aria-label={s.paused ? 'Resume' : 'Pause'}
        >
          {s.paused ? <Play fill="white" size={17} /> : <Pause fill="white" size={16} />}
        </button>
      </div>
      <div className="map">
        <MapView />
        <div className="north">
          N<Navigation2 size={14} fill="white" />
        </div>
        <button title="Expand map (M)" onClick={() => open('Map')}>
          <Expand size={16} />
        </button>
      </div>
      <div className="bottom">
        {mission && (
          <button className="timer glass" onClick={() => open('Dispatch')}>
            <Timer size={20} className="aqua" />
            <strong className={s.limit - s.elapsed < 30 ? 'urgent' : ''}>
              {fmtTime(Math.max(0, Math.ceil(s.limit - s.elapsed)))}
            </strong>
            <span />
            {challenge ? (
              <b>{Math.round(s.progress || 0)}%</b>
            ) : (
              <>
                <Route size={16} />
                {s.remaining} m
              </>
            )}
            <div className="progress" style={{ width: 100 * (1 - s.elapsed / s.limit) + '%' }} />
          </button>
        )}
      </div>
      <div className="actions">
        <div className="tools glass">
          <Tool icon={Waypoints} label="AI control (Tab)" onClick={() => open('Agents')} />
          <Tool icon={AudioLines} label="Assistant (V)" onClick={() => open('Assistant')} />
          <Tool icon={Cone} label="Traffic (T)" onClick={() => open('Traffic')} />
          <Tool icon={Camera} label="Cameras (C)" onClick={() => open('Cameras')} />
        </div>
        <button className="primary" onClick={action}>
          <kbd>{(settings.keys?.interact || 'e').toUpperCase()}</kbd>
          <Split size={24} strokeWidth={2.55} />
          {challenge ? s.prompt : mission ? prompt : 'Manage Traffic'}
        </button>
      </div>
      {camera !== 0 && (
        <div className="cameraTag glass">
          {cameras[camera]}{' '}
          {camera === 3 || camera === 4
            ? ' · ' + (player?.type || '') + ' ' + Math.round((player?.speed || 0) * 3.6) + ' km/h'
            : ''}
        </div>
      )}
      {(toast || s.paused || !online) && (
        <div className="notice glass">
          {!online ? 'Reconnecting to local simulation…' : toast || 'Paused  ·  Space to resume'}
        </div>
      )}
    </div>
  )
}
