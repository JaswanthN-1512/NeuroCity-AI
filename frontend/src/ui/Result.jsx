import { useGame, act, focus, set } from '../store'
import { Trophy, RotateCcw, TriangleAlert, Star } from 'lucide-react'
import { fmtTime } from './Hud'
export async function restart() {
  if (await act('restart')) focus(1, 0)
}
export default function Result() {
  const { state: s, panel } = useGame()
  if (!['success', 'failed'].includes(s.status) || panel) return null
  const win = s.status === 'success'
  return (
    <div className="overlay">
      <section className="panel result">
        {win ? <Trophy size={46} color="#ffd082" /> : <TriangleAlert size={46} color="#ff756c" />}
        <small>
          MISSION {String(s.mission).padStart(2, '0')} · {s.title || 'Save the Golden Hour'}
        </small>
        <h1>{win ? 'Mission complete' : 'Time expired'}</h1>
        <p>
          {win
            ? s.outcome || 'The patient reached City General Hospital.'
            : 'The objective was still open at the deadline.'}
        </p>
        {win && (
          <div className="stars">
            {[1, 2, 3].map((i) => (
              <Star key={i} color="#ffc570" fill={i <= (s.stars || 1) ? '#ffc570' : 'none'} />
            ))}
          </div>
        )}
        <div className="numbers">
          <div>
            <strong>{s.score}</strong>Score
          </div>
          <div>
            <strong>{fmtTime(Math.round(s.elapsed))}</strong>Response
          </div>
          <div>
            <strong>{s.metrics.congestion}%</strong>Congestion
          </div>
        </div>
        {!['Emergency', 'Challenge'].includes(s.mode) && win && (
          <button className="cta" onClick={() => act('resolve')}>
            Continue session
          </button>
        )}
        <button className="cta" onClick={restart}>
          <RotateCcw size={17} />
          Restart mission
        </button>
        <button className="row" onClick={() => set({ panel: 'Missions' })}>
          Mission selection
        </button>
      </section>
    </div>
  )
}
