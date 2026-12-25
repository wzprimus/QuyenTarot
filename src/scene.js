import { cosmos } from './cosmos.js'
import { distance, spacing } from './rail.js'
import {
  compactPhone,
  FrameBudget,
  initialLevel,
  resolution,
  profiles,
} from './quality.js'
import * as T from 'three'

const PI = Math.PI
const clamp = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => (1 - Math.cos(PI * clamp(x))) / 2
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const vertexShader = `
 varying vec2 v;
 varying vec3 side;
 void main(){ v=position.xy+.5; side=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`
const fragmentShader = `
 uniform sampler2D backTex, faceTex;
 uniform float shine, invertFace, power,phase,angle,flash;
 varying vec2 v;
 varying vec3 side;
 void main(){
   vec2 p=(abs(v-.5)-.5)*vec2(1.,1.55)+.042;
   // Geometry determines multisample coverage. A hard discard here would
   // erase the partially covered samples around the rounded corners.
   float edge=length(max(p,0.))+min(max(p.x,p.y),0.)-.042;
   float aa=clamp(.65*fwidth(edge),.0001,.018);
   bool front=side.z>.5;
   vec2 uv=front?v:vec2(1.-v.x,v.y);
   if(!front && invertFace>0.)uv=1.-uv;
   vec3 col=front?texture2D(backTex,uv).rgb:texture2D(faceTex,uv).rgb;
   vec3 foil=vec3(1.,.69,.27);
   vec3 reflection=vec3(1.,.86,.53);
   float sweep=uv.x+.38*uv.y-shine;
   float spec=exp(-sweep*sweep*41.);
   float facing=abs(sin(angle));
   float gloss=.5+.5*cos(uv.y*4.6-uv.x*3.+phase+angle*5.);
   if(front){
     float gold=smoothstep(.04,.55,col.r-col.b*.7);
     col=col*.93+gold*(reflection*.17*gloss+spec*.39*foil);
     col+=vec3(.026,.032,.046)*spec;
   }
   float border=smoothstep(-.006-aa,-.006+aa,edge);
   col=mix(col,foil*(.74+spec*.5+gloss*.46),border);
   if(abs(side.z)<.5)col=foil*(.55+.42*abs(side.y));
   float rim=exp(min(0.,edge)*76.);
   col=col*power+rim*(.08+.56*facing+.46*flash)*reflection;
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
 }
`

export async function setup(host, onFail, rail) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  if (!context) throw Error('WebGL2 unavailable')
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 1, 4000)
  const loader = new T.TextureLoader()
  async function texture(url) {
    const img = await loader.loadAsync(url)
    img.colorSpace = T.SRGBColorSpace
    img.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    return img
  }
  const back = await texture('/back.webp')
  renderer.initTexture(back)
  const outline = new T.Shape()
  outline.moveTo(-0.46, -0.5)
  outline.lineTo(0.46, -0.5)
  outline.quadraticCurveTo(0.5, -0.5, 0.5, -0.475)
  outline.lineTo(0.5, 0.475)
  outline.quadraticCurveTo(0.5, 0.5, 0.46, 0.5)
  outline.lineTo(-0.46, 0.5)
  outline.quadraticCurveTo(-0.5, 0.5, -0.5, 0.475)
  outline.lineTo(-0.5, -0.475)
  outline.quadraticCurveTo(-0.5, -0.5, -0.46, -0.5)
  const geometry = new T.ExtrudeGeometry(outline, {
    depth: 1.8,
    bevelEnabled: false,
    curveSegments: 10,
  })
  geometry.center()
  const cards = Array.from({ length: 10 }, (_, i) => {
    const mat = new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: T.FrontSide,
      uniforms: {
        backTex: { value: back },
        faceTex: { value: back },
        shine: { value: 0 },
        invertFace: { value: 0 },
        power: { value: 1 },
        phase: { value: 0 },
        angle: { value: 0 },
        flash: { value: 0 },
      },
    })
    const mesh = new T.Mesh(geometry, mat)
    scene.add(mesh)
    return { mesh, u: mat.uniforms, index: i }
  })
  const fx = cosmos(scene)
  await renderer.compileAsync(scene, camera)
  const compact = compactPhone(
    window.screen,
    navigator.maxTouchPoints,
    window.devicePixelRatio,
  )
  const budget = new FrameBudget(
    Math.min(initialLevel(navigator), compact ? 2 : 4),
  )
  let w,
    h,
    unit,
    frame = 0,
    last = 0,
    disabled = false,
    lastSample = 0,
    dirty = false
  let pointerX = 0,
    pointerY = 0,
    tiltX = 0,
    tiltY = 0,
    burst = -5000
  let deviceX = 0,
    deviceY = 0
  const meter = document.querySelector('#meter')
  let started = 0
  let starved = 0
  let pausedAt = 0
  let pausedTime = 0
  let step = 0
  let flipping = false
  function report() {
    const name = profiles[budget.level].name
    host.dataset.level = name
    host.dataset.fps = String(budget.fps)
    meter.textContent = name + ' · ' + (budget.fps || '…') + ' FPS'
  }
  let state = { home: true, index: 0, cards: [], open: [], reduce: false },
    change = 0,
    old = [],
    textures = [],
    generation = 0
  function resize() {
    w = host.clientWidth
    h = host.clientHeight
    if (!w || !h) return
    unit = Math.min(w * 0.347, h * 0.332, 208)
    step = spacing(w, h)
    camera.aspect = w / h
    camera.position.z = h / (2 * Math.tan(PI / 10))
    camera.updateProjectionMatrix()
    const pixel = resolution(
      budget.level,
      w,
      h,
      window.devicePixelRatio,
      compact,
    )
    if (
      canvas.width !== Math.floor(w * pixel) ||
      canvas.height !== Math.floor(h * pixel)
    ) {
      renderer.setDrawingBufferSize(w, h, pixel)
    }
    fx.resize(profiles[budget.level], pixel, unit)
    report()
  }
  const observer = new ResizeObserver(() => {
    resize()
    wake()
  })
  observer.observe(host)
  resize()
  // Reuse the five meshes nearest the current card, including the far end
  // of a ten-card spread, when gathering the cards back into the fan.
  function fanSlot(i) {
    return state.open.length || state.index !== 0
      ? distance(i, state.index, state.cards.length)
      : i - 2
  }
  function poses(i, ms) {
    const flip = state.open.includes(i) ? PI : 0
    if (state.home) {
      const j = fanSlot(i),
        a = Math.abs(j)
      return [
        j * 0.345,
        -0.053 * j * j + 0.045,
        -0.14 * a,
        -0.29 * j,
        -0.13 * j,
        1 - 0.065 * a,
        1.55,
        1 - 0.12 * a,
      ]
    }
    const j = distance(i, rail.position, state.cards.length),
      a = Math.abs(j)
    const size = Math.min(w * 0.46, h * 0.386, 238) / unit
    // Compensate for perspective so the projected center follows the finger.
    const z = -a * 0.4
    const target = [
      (j * step * (1 - (z * unit) / camera.position.z)) / unit,
      -a * 0.16,
      z,
      -0.16 * j,
      flip - 0.23 * j,
      size,
      1.72,
      1,
    ]
    if (!state.deal || ms >= 2000) return target
    // Gather into a stack, revolve, then move each card into its place.
    const count = state.cards.length,
      theta = (i / count) * PI * 2 + ease((ms - 320) / 1250) * PI * 2
    const orbit = [
      Math.sin(theta) * 0.88,
      Math.cos(theta) * 0.86,
      0.13 * Math.cos(theta),
      -theta + (i > count * 0.5 ? PI * 2 : 0),
      0,
      0.36,
      1.55,
      1,
    ]
    const pile = [0, 0, -0.03 * i, 0, 0, 0.78, 1.55, 1]
    const pose = mix(pile, orbit, ease((ms - 340 - i * 16) / 520))
    target[3] -= 2 * PI
    return mix(pose, target, ease((ms - 1190 - (count - i) * 22) / 540))
  }
  function render(t) {
    frame = 0
    if (document.hidden || disabled || !h) return
    // On 120+ Hz displays draw on alternate vsyncs, never skip a 60 Hz tick.
    if (!state.reduce && t - last < 9 && last) {
      wake()
      return
    }
    if (!started) started = t
    const dt = last ? t - last : 0
    if (dirty) {
      resize()
      dirty = false
    }
    const { home, reduce, deal } = state,
      ms = reduce ? 3000 : t - change
    // Resume ambient drift from the frame underneath the dialog.
    if (pausedAt) {
      pausedTime += t - pausedAt
      pausedAt = 0
    }
    const time = reduce ? 0 : (t - pausedTime) / 1000
    const smoothing = 1 - Math.exp(-Math.max(1, dt || 16) / 88)
    tiltX = reduce ? 0 : tiltX + (pointerX + deviceX - tiltX) * smoothing
    tiltY = reduce ? 0 : tiltY + (pointerY + deviceY - tiltY) * smoothing
    rail.sample(t)
    const age = reduce ? 2 : clamp((t - burst) / 1150)
    const pulse = age > 0 && age < 1 ? Math.sin(PI * age) ** 2 : 0
    const transit = deal ? Math.sin(PI * clamp(ms / 1890)) ** 2 : 0
    camera.position.x = -tiltX * unit * 0.14
    camera.position.y = tiltY * unit * 0.1
    camera.position.z =
      h / (2 * Math.tan(PI / 10)) + unit * (transit * 0.51 - pulse * 0.15)
    camera.rotation.z = 0.065 * transit * Math.sin(ms * 0.0045)
    fx.draw(time, pulse, tiltX, tiltY, reduce)
    const moving = ms < (deal ? 2000 : 760)
    const intro =
      home && !reduce && document.body.classList.contains('arriving')
    for (const c of cards) {
      const i = c.index,
        m = c.mesh
      m.visible = home
        ? i < Math.max(5, state.cards.length) && Math.abs(fanSlot(i)) <= 2
        : i < state.cards.length
      if (!m.visible) continue
      let dest = poses(i, ms)
      if (old[i] && ms < 620)
        dest[3] += 2 * PI * Math.round((old[i][3] - dest[3]) / (2 * PI))
      let k = ease(ms / (deal ? 365 : 620))
      let pose = dest
      if (old[i] && k < 1) {
        if (flipping) {
          // A flip rotates independently of the horizontal scroll position.
          if (i === state.open.at(-1)) pose[4] -= PI * (1 - k)
        } else pose = mix(old[i], dest, k)
      }
      if (intro) {
        const fan = ease(
          (t -
            Number(document.body.dataset.arrival) -
            1130 -
            Math.abs(i - 2) * 70) /
            870,
        )
        pose = mix([0, -0.13, -i * 0.03, -0.1, 0, 0.74, 1.55, 0.9], pose, fan)
      }
      c.pose = pose
      const [x, y, z, rz, ry, scale, ratio, power] = pose
      const lift = !deal && k < 1 ? Math.sin(PI * k) : 0
      m.scale.set(unit * scale, unit * scale * ratio, 1)
      m.position.set(
        x * unit,
        (y + 0.019 * Math.sin(1.36 * time + i * 0.6) + lift * 0.065) * unit,
        (z + lift * 0.15) * unit,
      )
      m.rotation.set(
        reduce
          ? 0
          : 0.045 * Math.sin(time + i * 0.17) +
              tiltY * 0.27 +
              transit * 0.26 * Math.sin(time * 3 + i),
        ry + (reduce ? 0 : 0.06 * Math.cos(time * 0.87) + tiltX * 0.36),
        rz,
        'ZXY',
      )
      c.u.shine.value = reduce
        ? -1
        : moving
          ? (ms / 560) * 2 - 0.28
          : ((time * 0.26 + i * 0.11) % 3.8) - 1
      c.u.power.value = power
      c.u.phase.value = time * 1.15 + i * 0.39 + tiltY * 5
      c.u.angle.value = m.rotation.y
      c.u.flash.value = pulse
    }
    renderer.render(scene, camera)
    if (!reduce && dt > 0 && t - started > 600) {
      // Under persistent software-renderer load, use compositor-only cards.
      // Never classify an isolated long frame or a 30 Hz power-saving cap as failure.
      starved = budget.level === 0 && dt > 46 ? starved + Math.min(dt, 200) : 0
      if (starved > 1600) {
        fail()
        return
      }
      if (budget.sample(dt)) dirty = true
      if (lastSample !== budget.samples) {
        lastSample = budget.samples
        report()
      }
    }
    last = t
    if (!reduce && (!overlay.open || moving || rail.spring)) wake()
    else pausedAt = t
  }
  function wake() {
    if (!frame && !disabled) frame = requestAnimationFrame(render)
  }
  function fail() {
    if (disabled) return
    disabled = true
    rail.wake = null
    ++generation
    observer.disconnect()
    cancelAnimationFrame(frame)
    textures.forEach((texture) => texture.dispose())
    back.dispose()
    geometry.dispose()
    cards.forEach((c) => c.mesh.material.dispose())
    fx.dispose()
    renderer.dispose()
    host.classList.remove('cosmic')
    meter.hidden = true
    delete host.dataset.level
    host.replaceChildren()
    onFail()
  }
  canvas.addEventListener('webglcontextlost', fail)
  document.addEventListener('visibilitychange', () => {
    last = 0
    starved = 0
    budget.reset()
    wake()
  })
  const overlay = document.querySelector('#panel')
  overlay.addEventListener('close', () => {
    last = 0
    starved = 0
    budget.reset()
    wake()
  })
  host.addEventListener('tilt', ({ detail }) => {
    deviceX = detail.x
    deviceY = detail.y
  })
  rail.wake = wake
  host.parentNode.addEventListener('pointermove', (e) => {
    if (!state.home && (e.buttons || e.pointerType === 'touch')) return
    const rect = host.getBoundingClientRect()
    pointerX = (e.clientX - rect.left) / w - 0.5
    pointerY = (e.clientY - rect.top) / h - 0.5
  })
  for (const evt of ['pointerleave', 'pointerup', 'pointercancel'])
    host.parentNode.addEventListener(evt, () => {
      pointerX = pointerY = 0
    })
  host.append(canvas)
  host.classList.add('cosmic')
  return function update(next) {
    if (disabled) return
    if (
      !state.home &&
      !next.home &&
      state.cards === next.cards &&
      state.open === next.open &&
      state.reduce === next.reduce
    ) {
      state = next
      wake()
      return
    }
    flipping = !state.home && !next.home && next.open.length > state.open.length
    if (state.cards !== next.cards) {
      const token = ++generation
      textures.forEach((tex) => tex.dispose())
      textures = []
      cards.forEach((c) => {
        c.u.faceTex.value = back
      })
      next.cards.forEach(({ id, reversed }, i) => {
        cards[i].u.invertFace.value = +reversed
        texture('/cards/' + id + '.webp')
          .then((tex) => {
            if (token !== generation) {
              tex.dispose()
              return
            }
            textures.push(tex)
            cards[i].u.faceTex.value = tex
            wake()
          })
          .catch(() => {
            if (token === generation) fail()
          })
      })
    }
    old = cards.map((c) => (c.mesh.visible ? c.pose : null))
    change = performance.now()
    if (next.deal || next.open.length > state.open.length)
      burst = change + (next.deal ? 250 : 80)
    else if (next.home || next.reduce) burst = -5000
    if (state.reduce !== next.reduce) {
      last = 0
      budget.reset()
    }
    state = next
    resize()
    wake()
  }
}
