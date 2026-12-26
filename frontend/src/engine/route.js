import * as T from 'three'
import { elevation } from '../city/streets'

// A narrow depth-tested strip with feathered edges and travelling chevrons.
export function guide(scene, city) {
  const bridges = city.roads.filter((r) => r.kind === 'Flyover')
  function height(x, z) {
    for (const r of bridges) {
      const [a, b] = r.points[0],
        [u, v] = r.points.at(-1)
      const d = ((x - a) * (u - a) + (z - b) * (v - b)) / r.length
      if (d >= 0 && d <= r.length && Math.abs((x - a) * (v - b) - (z - b) * (u - a)) / r.length < 5)
        return elevation(r, d)
    }
    return 0
  }
  const group = new T.Group()
  scene.add(group)
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 v;
 void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v; uniform float t;
 void main(){
 float r=abs(v.x*2.-1.);
 float edge=1.-smoothstep(0.,.035,abs(r-.6));
 float bleed=.29*exp(-abs(r-.6)*8.);
 float fill=(1.-smoothstep(.51,.63,r))*.26;
 float a=mod(v.y+r*2.8-t*2.4,7.);
 float arrow=(1.-smoothstep(.32,.37,r))*(1.-smoothstep(.44,.51,abs(a-3.5)));
 gl_FragColor=vec4(.02,.94,1.,fill+.72*edge+bleed+.83*arrow);
 }`,
  })
  let last = ''
  return (s, t) => {
    mat.uniforms.t.value = t
    const key = JSON.stringify(s.routes)
    if (key === last) return
    last = key
    for (const child of group.children) child.geometry.dispose()
    group.clear()
    for (const route of s.routes) {
      if (route.length < 2) continue
      const curve = new T.CatmullRomCurve3(
        route.map(([x, z]) => new T.Vector3(x, 0.131 + height(x, z), z)),
      )
      const len = curve.getLength(),
        n = Math.max(10, Math.ceil(len / 1.4))
      const pts = curve.getSpacedPoints(n),
        pos = [],
        uv = [],
        idx = []
      pts.forEach((p, i) => {
        const dir = pts[Math.min(n, i + 1)]
          .clone()
          .sub(pts[Math.max(0, i - 1)])
          .normalize()
        for (let side of [-1, 1]) {
          pos.push(p.x + dir.z * side * 2.63, p.y, p.z - dir.x * side * 2.63)
          uv.push((side + 1) / 2, (len * i) / n)
        }
        const j = i * 2
        if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
      })
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.setIndex(idx)
      group.add(new T.Mesh(geometry, mat))
    }
  }
}
