import * as T from 'three'

// Procedural atmosphere. The same sun vector lights the water and streets.
export const env = {
  day: { value: 0.26 },
  dusk: { value: 1 },
  sun: { value: new T.Vector3(0.46, 0.104, -0.85).normalize() },
  clock: { value: 0 },
  wet: { value: 0.8 },
  mist: { value: 0.0038 },
  cloud: { value: 0.19 },
}
const common = `
uniform vec3 sun;
uniform float day,dusk,clock,wet,mist,cloud;
varying vec3 pos;
float hash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 float a=.5; float n=0.;
 for(int i=0;i<5;i++){n+=a*noise(p);p=mat2(1.78,1.2,-1.2,1.78)*p+7.3;a*=.53;}
 return n;
}
vec3 haze(){
 return mix(mix(vec3(.089,.127,.204),vec3(.84,.92,.99),day),vec3(1.,.63,.48),dusk*.96);
}
vec3 foggy(vec3 c){
 float range=length(pos-cameraPosition);
 return mix(c,haze(),1.-exp(-range*range*mist*mist));
}
`
const sky = `
void main(){
 vec3 dir=normalize(pos-cameraPosition);
 float h=max(0.,dir.y),r=length(dir-sun);
 vec3 high=mix(vec3(.019,.038,.105),vec3(.16,.54,.91),day);
 high=mix(high,vec3(.19,.22,.42),dusk);
 vec3 sky=mix(high,haze(),exp(-h*5.));
 sky+=dusk*vec3(.26,.05,-.045)*exp(-h*9.);
 vec2 uv=dir.xz/(.06+h)*vec2(1.25,.72)+clock*.003;
 float n=fbm(uv+fbm(uv*.5));
 float clouds=smoothstep(.435-cloud*.18,.69-cloud*.23,n)*smoothstep(.0,.11,h);
 vec3 edge=mix(mix(vec3(.18,.19,.25),vec3(1.),day),vec3(1.,.62,.48),dusk);
 vec3 shade=mix(mix(vec3(.045,.065,.13),vec3(.68,.73,.84),day),vec3(.34,.30,.405),dusk);
 sky=mix(sky,mix(edge,shade,smoothstep(.48-cloud*.17,.72-cloud*.2,n)),clouds);
 sky=mix(sky,vec3(dot(sky,vec3(.29,.56,.15)))*vec3(.81,.88,.99),cloud*.62);
 sky+=(1.-cloud*.89)*dusk*(vec3(.56,.245,.046)*exp(-r*3.)+vec3(.7,.41,.13)*exp(-r*11.))*(1.-clouds*.66);
 sky+=vec3(1.,.97,.74)*(1.-smoothstep(.015,.017,r))*(1.-cloud)*(day+dusk);
 gl_FragColor=vec4(sky,1.);
}`
const sea = `
void main(){
 vec3 dir=normalize(pos-cameraPosition);
 vec2 p=pos.xz*vec2(.8,3.);
 float n=noise(p+clock*.7)+noise(p*2.-clock*.49)*.5+noise(p*7.+clock)*.21;
 vec3 c=mix(vec3(.03,.09,.14),vec3(.05,.45,.57),day);
 c=mix(c,vec3(.255,.305,.413),dusk);
 c=mix(c,haze(),.07+pow(n*.66,3.)*.48);
 float beam=abs(normalize(dir.xz).x-sun.x);
 c+=vec3(1.,.51,.18)*dusk*exp(-beam*7.)*(.33+smoothstep(.85,1.4,n)*1.1);
 c+=smoothstep(1.4,1.62,n)*.4;
 gl_FragColor=vec4(mix(c,haze(),smoothstep(140.,1040.,length(pos-cameraPosition))),1.);
}`
export function shader(fragment) {
  return new T.ShaderMaterial({
    uniforms: env,
    side: T.DoubleSide,
    vertexShader: `varying vec3 pos;
 void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: common + fragment,
  })
}
export function atmosphere(scene) {
  const dome = new T.Mesh(new T.SphereGeometry(1450, 32, 16), shader(sky))
  dome.material.depthWrite = false
  dome.renderOrder = -5
  const ocean = new T.Mesh(new T.PlaneGeometry(2600, 2600), shader(sea))
  ocean.rotation.x = -Math.PI / 2
  ocean.position.y = -1.5
  scene.add(dome, ocean)
  const hemi = new T.HemisphereLight(0xffe6ee, 0x98859c, 1.4)
  const light = new T.DirectionalLight(0xffb171, 2.2)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 1, far: 410 })
  light.shadow.normalBias = 0.06
  light.shadow.bias = -0.00035
  light.shadow.mapSize.set(1024, 1024)
  scene.add(hemi, light, light.target)
  scene.fog = new T.FogExp2(0xefaa91, 0.0045)
  return { hemi, light, dome }
}
const color = (hex) => new T.Color(hex)
export function updateSky(scene, rig, s, t, dt) {
  let h = s.minute / 60,
    alt = Math.cos(((h - 12) * Math.PI) / 12),
    dusk = Math.exp(-Math.pow(alt / 0.29, 2))
  let day = T.MathUtils.smoothstep(alt, -0.16, 0.52)
  let cloud = { Clear: 0, Cloudy: 0.84, 'Light rain': 0.22, 'Heavy rain': 0.89, Fog: 0.87 }[s.weather]
  let wet = s.weather.includes('rain') ? 0.96 : 0.05
  const lerp = (v, x) => (v.value = T.MathUtils.damp(v.value, x, 3, dt))
  lerp(env.day, day)
  lerp(env.dusk, dusk)
  lerp(env.wet, wet)
  lerp(env.cloud, cloud)
  day = env.day.value
  dusk = env.dusk.value
  cloud = env.cloud.value
  env.clock.value = t
  env.sun.value.lerp(
    new T.Vector3(Math.sin(((h - 12) * Math.PI) / 12) * 0.385, alt - 0.021, -0.89).normalize(),
    Math.min(1, dt * 4),
  )
  rig.light.position.copy(env.sun.value).multiplyScalar(180)
  rig.light.position.y = Math.max(54, rig.light.position.y)
  rig.hemi.intensity = (0.44 + day * 1.52 + dusk * 1.05) * (1 - cloud * 0.23)
  rig.hemi.color.copy(
    color(0x8aa3ff)
      .lerp(color(0xe1ecff), day)
      .lerp(color(0xffdfed), dusk * 0.71),
  )
  rig.light.color.copy(color(0xfff2de).lerp(color(0xff9349), dusk))
  rig.light.intensity = (day * 2.03 + dusk * 2.48) * (1 - cloud * 0.72)
  scene.fog.color.copy(
    color(0x1a2843)
      .lerp(color(0xbddffd), day)
      .lerp(color(0xffab89), dusk * 0.91)
      .lerp(color(0x8794ab), cloud * 0.64),
  )
  scene.fog.density = env.mist.value = T.MathUtils.damp(
    env.mist.value,
    s.weather === 'Fog' ? 0.017 : 0.0037 + cloud * 0.002,
    3,
    dt,
  )
  return Math.min(1, 1 - day + dusk * 0.58 + cloud * 0.4)
}
export const asphalt = () =>
  shader(`
void main(){
 vec2 p=pos.xz;
 float f=noise(p*1.22)+.5*noise(p*5.);
 float grit=hash(floor(p*46.));
 float gloss=smoothstep(.4,1.13,f);
 vec3 base=mix(vec3(.085,.105,.145),vec3(.26,.278,.31),day)+vec3(.016,.015,.027)*dusk;
 vec3 v=normalize(pos-cameraPosition);
 vec3 reflection=mix(haze(),vec3(.37,.38,.51),.55)*(.48+.24*noise(vec2(p.x*1.5,p.y*.09)));
 float flare=exp(-abs(v.x-sun.x+(f-.75)*.13)*6.);
 base=mix(base,reflection,wet*(.25+gloss*.55)*(.33+day*.57+dusk*.55)*(1.-abs(v.y)));
 base+=wet*flare*dusk*vec3(.42,.193,.076)*(.11+.73*gloss);
 base+=(grit-.5)*.049+(f-.75)*.034;
 gl_FragColor=vec4(foggy(base),1.);
}`)
