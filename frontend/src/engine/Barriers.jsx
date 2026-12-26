import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier'
import { useGame } from '../store'
import { sample } from '../city/streets'
// Only the temporary work-zone objects use gravity/contact resolution.
export default function Barriers() {
  const city = useGame((s) => s.city),
    closed = useGame((s) => s.state.closed),
    paused = useGame((s) => s.state.paused)
  return (
    <Physics paused={paused} timeStep={1 / 30}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[500, 0.1, 500]} position={[0, -0.015, 0]} />
      </RigidBody>
      {city.roads
        .filter((r) => closed.includes(r.id))
        .map((r) => {
          const [x, z, angle] = sample(r.points, r.length / 2)
          return [-1, 0, 1].map((i) => (
            <RigidBody
              colliders="cuboid"
              key={r.id + i}
              rotation={[0, angle, 0]}
              position={[x + i * 2.14 * Math.cos(angle), 1.6, z - i * 2.14 * Math.sin(angle)]}
              restitution={0.15}
            >
              <mesh>
                <boxGeometry args={[2, 0.9, 0.52]} />
                <meshStandardMaterial color="#f36d28" />
              </mesh>
              <mesh>
                <boxGeometry args={[2.01, 0.25, 0.54]} />
                <meshBasicMaterial color="#ffedcc" />
              </mesh>
            </RigidBody>
          ))
        })}
    </Physics>
  )
}
