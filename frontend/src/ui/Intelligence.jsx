import { useEffect, useState, useRef } from 'react'
import { set, act, api, notice, useGame, focus, live } from '../store'
import { useData, Toggle, Go, Select } from './Controls'
import { Mic, SendHorizontal } from 'lucide-react'

export function Agents() {
  const s = useGame((v) => v.state),
    agents = useData('ai/agents', 1800)
  return (
    <>
      <Toggle label="AI autopilot" value={s.autopilot} onChange={(v) => act('autopilot', v)} />
      <p>Manual changes take priority. Toggle autopilot off and on to reset overrides.</p>
      <Go to="Assistant">Ask the assistant</Go>
      {agents?.map((a) => (
        <div className="section" key={a.agent}>
          <div className="split">
            <strong>{a.agent}</strong>
            <small>{a.overridden ? 'Manual' : a.tool}</small>
          </div>
          <p>{a.reason}</p>
        </div>
      ))}
      <small>Actions · stopped before → 5 s later</small>
      {!s.logs.length && <p>No actions this session.</p>}
      {s.logs
        .slice()
        .reverse()
        .map((log, i) => (
          <div className="section" key={i}>
            <strong>
              {log.agent} · {log.action.replaceAll('_', ' ')}
            </strong>
            <em>{log.reason}</em>
            {log.before}% → {log.after != null ? log.after + '%' : 'Measuring…'}
          </div>
        ))}
    </>
  )
}
export function Assistant() {
  const [messages, update] = useState(live.chat || []),
    [value, change] = useState(''),
    [busy, lock] = useState(false)
  const ref = useRef(null),
    Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])
  async function send(q) {
    if (!q.trim() || busy) return
    change('')
    lock(true)
    try {
      const result = await api('ai/command', { value: q, uid: crypto.randomUUID() })
      if (result.focus) focus(result.focus)
      if (result.road) set({ road: result.road })
      const volume = useGame.getState().settings.voice
      if (volume > 0 && window.speechSynthesis) {
        const voice = new SpeechSynthesisUtterance(result.message)
        voice.volume = volume * useGame.getState().settings.master
        speechSynthesis.speak(voice)
      }
      update((live.chat = [...messages, [q, result.message]].slice(-14)))
    } catch (e) {
      update((live.chat = [...messages, [q, e.message]].slice(-14)))
    } finally {
      lock(false)
    }
  }
  function voice() {
    const rec = new Speech()
    rec.lang = 'en-IN'
    rec.onerror = () => notice('Speech input unavailable. Type your command instead.')
    rec.onresult = (e) => change(e.results[0][0].transcript)
    rec.start()
  }
  return (
    <>
      <small>Local assistant · structured commands</small>
      <p>Ask about conditions or give an instruction. Supported commands run immediately.</p>
      <div className="chat">
        {messages.map(([q, a], i) => (
          <div key={i}>
            <b>{q}</b>
            <p>{a}</p>
          </div>
        ))}
        <div ref={ref} />
      </div>
      <div className="chips">
        {[
          'Optimize signals',
          'Follow ambulance',
          'Predict congestion',
          'Most congested road',
          'Set time to 6 PM',
          'Show alternative routes',
          'Previous mission',
        ].map((q) => (
          <button className="chip" key={q} onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(value)
        }}
        className="chatinput"
      >
        <input
          aria-label="City command"
          autoFocus
          placeholder="Ask NeuroCity…"
          value={value}
          onChange={(e) => change(e.target.value)}
          maxLength={400}
        />
        {Speech && (
          <button type="button" onClick={voice} title="Browser speech recognition">
            <Mic size={17} />
          </button>
        )}
        <button disabled={busy} aria-label="Send">
          <SendHorizontal size={19} />
        </button>
      </form>
      {busy && <p>Checking city state…</p>}
    </>
  )
}
export function Analytics() {
  const { state: s, city, road } = useGame(),
    history = useData('analytics/traffic', 2000) || [],
    sc = useData('ml/metrics')
  const [forecast, show] = useState(null),
    [busy, lock] = useState(false)
  const m = s.metrics
  const fleet = s.cars.reduce((obj, c) => ({ ...obj, [c.type]: (obj[c.type] || 0) + 1 }), {})
  return (
    <>
      <div className="numbers">
        <div>
          <strong>{m.congestion}%</strong>Stopped
        </div>
        <div>
          <strong>{m.waiting}s</strong>Mean wait
        </div>
        <div>
          <strong>{m.travel}s</strong>Mean journey
        </div>
      </div>
      <small>Stopped share · last 2 minutes</small>
      {history.length > 1 ? (
        <svg className="chart" viewBox="0 0 360 102">
          {[25, 50, 75].map((i) => (
            <path stroke="#c5e4f522" d={'M0 ' + i + ' H360'} key={i} />
          ))}
          <polyline
            fill="none"
            stroke="#42eee8"
            strokeWidth="2.5"
            points={history
              .slice(-60)
              .map(
                (p, i) => (i * 359) / (Math.min(history.length, 60) - 1) + ',' + (101 - p.congestion),
              )}
          />
        </svg>
      ) : (
        <p>Collecting two-second samples…</p>
      )}
      <p>
        {m.journeys} completed trips · {m.throughput} crossings · {m.recovered} timed-out queues removed
      </p>
      <div className="chips">
        {Object.entries(fleet).map(([k, n]) => (
          <span className="chip" key={k}>
            {k} {n}
          </span>
        ))}
      </div>
      <small>Signal policy · observed samples</small>
      {['Fixed', 'Adaptive', 'AI'].map((name) => {
        const rows = history.filter((p) => p.policy === name)
        return (
          <div className="split" key={name}>
            {name}
            <em>
              {rows.length
                ? Math.round(rows.reduce((sum, p) => sum + p.congestion, 0) / rows.length) +
                  '% stopped · ' +
                  rows.length +
                  ' samples'
                : 'No samples'}
            </em>
          </div>
        )
      })}
      <small>Simulated road forecasts</small>
      <Select
        label="Road"
        value={road}
        items={city.roads.map((r) => [r.id, r.id + ' · ' + r.name])}
        onChange={(road) => {
          set({ road })
          show(null)
        }}
      />
      <button
        className="cta"
        disabled={busy}
        onClick={async () => {
          lock(true)
          try {
            show(await api('ml/predict-congestion', { key: road }))
          } catch (e) {
            notice(e.message)
          } finally {
            lock(false)
          }
        }}
      >
        {busy ? 'Loading models…' : 'Estimate road conditions'}
      </button>
      {forecast && (
        <div className="section">
          <strong>
            {forecast.road} · {forecast.source}
          </strong>
          <p>
            {forecast.congestion}% queued · {forecast.travelSeconds}s traversal ·{' '}
            {forecast.highRisk ? 'High' : 'Lower'} risk {forecast.anomaly ? ' · Unusual conditions' : ''}
          </p>
          {forecast.emergencySeconds && (
            <em>Emergency ETA {forecast.emergencySeconds}s · graph estimate</em>
          )}
        </div>
      )}
      {sc?.available && (
        <>
          <p>
            Held-out simulation results · {sc.rows.toLocaleString()} observations · 10 s queue forecast.
            Errors are mean absolute / root mean squared.
          </p>
          {['congestion', 'travel'].map((k) => (
            <div className="section" key={k}>
              <strong>
                {k === 'congestion' ? 'Stopped share (percentage points)' : 'Traversal (seconds)'}
              </strong>
              {Object.entries(sc[k].scores).map(([method, r]) => (
                <div key={method} className="split">
                  {method}
                  <em>
                    {r.mae} / {r.rmse}
                  </em>
                </div>
              ))}
            </div>
          ))}
          <p>
            Risk classification · {Math.round(sc.risk.accuracy * 100)}% accuracy · F1{' '}
            {sc.risk.f1.toFixed(2)}. Simulation only.
          </p>
        </>
      )}
      <Go to="Achievements">Results and leaderboard</Go>
      <Go to="Performance" />
    </>
  )
}
export function Achievements() {
  const s = useGame((v) => v.state),
    history = useData('missions/results') || []
  return (
    <>
      <h2>{s.xp.toLocaleString()} XP</h2>
      <p>Challenge {s.unlocked} available</p>
      <div className="chips">
        {s.badges.map((b) => (
          <span className="chip" key={b}>
            ★ {b}
          </span>
        ))}
      </div>
      {!history.length && <p>Complete a mission to record your first result.</p>}
      <small>Local leaderboard</small>
      {history
        .slice()
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((r, i) => (
          <div className="split" key={i}>
            #{i + 1} · Mission {r.mission}
            <strong>
              {r.score} pts · {r.seconds}s
            </strong>
          </div>
        ))}
      <small>Recent shifts</small>
      {history.slice(0, 12).map((r, i) => (
        <div className="section" key={i}>
          Mission {r.mission} · {r.difficulty}
          <em>
            {r.status} · {r.seconds}s · {r.score} pts
          </em>
        </div>
      ))}
    </>
  )
}
export function Performance() {
  const s = useGame((v) => v.state)
  const p = live.perf
  const rows = {
    'Rendered FPS': p.fps,
    'Frame time': p.ms + ' ms',
    'Internal height': p.height + ' px',
    'Draw calls': p.calls,
    Triangles: p.tris,
    Textures: p.assets,
    Traffic: s.cars.length,
    Pedestrians: s.people,
    'Simulation step': s.tickMs + ' ms',
    'Socket round trip': live.rtt == null ? 'Measuring' : live.rtt + ' ms',
    'JS heap': performance.memory
      ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MiB'
      : 'Unavailable',
  }
  return (
    <>
      {Object.entries(rows).map(([label, value]) => (
        <div key={label} className="split">
          {label}
          <strong>{value ?? 'Sampling…'}</strong>
        </div>
      ))}
      <p>30–45 FPS is the target. Measurements describe the current device only.</p>
      <Go to="Settings" />
    </>
  )
}
