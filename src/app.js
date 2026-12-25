import { tiltControl } from './motion.js'
import './app.css'
import { sky } from './astrolabe.js'
import { temple } from './temple.js'
import { interpret, summary, positions } from './reading.js'
import { CardRail, distance, spacing } from './rail.js'
import {
  switchLayout,
  openPanel,
  closePanel,
  isClosing,
  flatDeck,
} from './transitions.js'

const $ = (s) => document.querySelector(s)
for (const event of ['selectstart', 'copy', 'cut']) {
  document.addEventListener(event, (e) => e.preventDefault())
}
const panel = $('#panel'),
  hit = $('#hit'),
  sheet = $('#sheet')
const EMPTY = []
const rail = new CardRail()
const motion = tiltControl($('#gl'))
const meter = $('#meter')
let showFPS = false
let reading,
  view = 'home',
  index = 0,
  opened = [],
  dealTimer,
  updateScene,
  pending,
  error = false
let timer,
  expiry = 0,
  budget = 0,
  sequence = 0,
  gesture,
  hold,
  blockedUntil = 0
let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
try {
  reduce = JSON.parse(localStorage.getItem('reduce') ?? String(reduce))
} catch {}
sky()
temple(hit, $('#gl'))
function finishIntro() {
  document.body.classList.remove('arriving')
  $('#welcome')?.remove()
}
function skipIntro() {
  const welcome = $('#welcome')
  if (!welcome || welcome.dataset.skipping) return
  if (reduce || !welcome.animate) return finishIntro()
  welcome.dataset.skipping = 'true'
  // Continue from the current reveal rather than jumping to its end.
  for (const el of [welcome, $('#frame')]) {
    const style = getComputedStyle(el)
    const from = { opacity: style.opacity, transform: style.transform }
    el.getAnimations().forEach((a) => a.cancel())
    const to =
      el === welcome
        ? { opacity: 0, transform: 'translateY(-54%) scale(1.04)' }
        : { opacity: 1, transform: 'none' }
    el.animate([from, to], {
      duration: 265,
      easing: 'ease-out',
      fill: 'both',
    }).onfinish = () => {
      if (el === welcome) finishIntro()
      else el.getAnimations().forEach((a) => a.cancel())
    }
  }
}
if (!reduce) {
  document.body.classList.add('arriving')
  document.body.dataset.arrival = String(performance.now())
  setTimeout(finishIntro, 2350)
} else finishIntro()
function state() {
  return {
    home: view === 'home',
    cards: reading?.cards || EMPTY,
    index,
    open: opened,
    reduce,
  }
}
let flatFrame = 0
function drawFlat() {
  flatFrame = 0
  if (updateScene || view === 'home' || !reading) return
  const f = $('#fallback')
  const step = spacing(f.clientWidth, f.clientHeight)
  rail.sample(performance.now())
  for (const slide of f.querySelectorAll('.slide')) {
    const d = distance(
      Number(slide.dataset.slot),
      rail.position,
      reading.cards.length,
    )
    const a = Math.abs(d)
    slide.hidden = a > 1.8
    if (!slide.hidden) {
      slide.style.transform = `translate3d(${d * step}px,${a * step * 0.1}px,0) rotate(${d * 9}deg) scale(${1 - a * 0.055})`
    }
  }
  if (rail.spring) wakeRail()
}
function wakeRail() {
  if (rail.wake) rail.wake()
  else if (!flatFrame) flatFrame = requestAnimationFrame(drawFlat)
}
window.addEventListener('resize', () => {
  if (!updateScene) wakeRail()
})
function fallback() {
  const f = $('#fallback')
  if (updateScene) {
    f.replaceChildren()
    return
  }
  if (view === 'home') {
    const fan = [-2, -1, 0, 1, 2]
      .map(
        (i) =>
          `<img alt="" src="/back.webp" style="--r:${i * 16}deg;--x:${i * 34}%;--y:${i * i * 4}%;z-index:${3 - Math.abs(i)}">`,
      )
      .join('')
    flatDeck(f, fan, 'home', reduce || !reading)
  } else {
    const html = reading.cards
      .map((card, i) => {
        const visible = opened.includes(i)
        const url = visible ? '/cards/' + card.id + '.webp' : '/back.webp'
        return `<div class="slide" data-slot="${i}"><img class="face" src="${url}" alt="" style="--r:${visible && card.reversed ? 180 : 0}deg;--x:0;--y:0"></div>`
      })
      .join('')
    flatDeck(f, html, 'spread:' + opened.join(','), reduce)
    wakeRail()
  }
}
function accent() {
  if (reduce) return
  $('#aura').animate?.(
    [{ opacity: 0.36 }, { opacity: 0.54 }, { opacity: 0.36 }],
    { duration: 900 },
  )
}
function scene(deal = false) {
  document.body.classList.toggle('reduced', reduce)
  updateScene?.({ ...state(), deal })
  fallback()
}
function loseScene() {
  document.body.classList.add('lite')
  motion.stop()
  meter.hidden = true
  updateScene = null
  fallback()
}
import('./scene.js')
  .then((m) => m.setup($('#gl'), loseScene, rail))
  .then((fn) => {
    updateScene = fn
    scene()
  })
  .catch(loseScene)
function dateName(day) {
  const date = day ? new Date(day + 'T12:00:00+07:00') : new Date()
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(date)
}
function current() {
  return interpret(reading.cards[index])
}
// Keep one track per label. A second swipe during the fade replaces only
// its destination, so the old caption can't reappear after a faster swipe.
const captions = new Map()
function stopCaptions() {
  for (const track of captions.values()) track.animation.cancel()
  captions.clear()
}
function caption(el, text, delay = 0) {
  const track = captions.get(el)
  if (reduce || !el.animate) {
    track?.animation.cancel()
    captions.delete(el)
    el.textContent = text
    return
  }
  if (track?.text === text || (!track && el.textContent === text)) return
  if (track?.leaving && text !== el.textContent) {
    track.text = text
    return
  }
  const style = track && getComputedStyle(el)
  const from = {
    opacity: style?.opacity ?? '1',
    transform: style?.transform ?? 'none',
  }
  track?.animation.cancel()
  const next = { text, leaving: false }
  captions.set(el, next)
  function enter(wait, start = { opacity: 0, transform: 'translateY(4px)' }) {
    next.leaving = false
    el.textContent = next.text
    if (!next.text) {
      captions.delete(el)
      return
    }
    next.animation = el.animate(
      [start, { opacity: 1, transform: 'translateY(0)' }],
      {
        duration: 345,
        delay: wait,
        easing: 'cubic-bezier(.2,.6,.3,1)',
        fill: 'backwards',
      },
    )
    next.animation.onfinish = () => {
      if (captions.get(el) === next) captions.delete(el)
    }
  }
  // Reverse a quick back-swipe from the current frame without blanking the title.
  if (text === el.textContent) {
    enter(0, from)
    return
  }
  if (!el.textContent) {
    enter(185 + delay)
    return
  }
  next.leaving = true
  next.animation = el.animate(
    [from, { opacity: 0, transform: 'translateY(-2px)' }],
    { duration: 190, delay, easing: 'ease-in-out', fill: 'both' },
  )
  next.animation.onfinish = () => {
    if (captions.get(el) !== next) return
    next.animation.cancel()
    enter(0)
  }
}
function paint(deal = false, instant = false) {
  const home = view === 'home',
    cards = reading?.cards || EMPTY
  const headline = $('#headline'),
    controls = $('#controls')
  const switching = document.body.classList.contains('reading') === home
  const enter = switching && switchLayout(home, instant || reduce)
  document.body.classList.toggle('reading', !home)
  if (home) {
    stopCaptions()
    headline.innerHTML = `<div class="line">${dateName(reading?.day)}</div><h1>Tarot hôm nay</h1><p class="sub">Dành cho <strong>Phùng Văn Quyền</strong></p>`
    hit.setAttribute(
      'aria-label',
      error
        ? 'Kết nối lại'
        : opened.length
          ? 'Xem lại trải bài'
          : 'Rút bài hôm nay',
    )
    controls.innerHTML = error
      ? '<p class="message">Chưa thể kết nối.</p>'
      : '<svg class="phases" aria-hidden="true" viewBox="0 0 184 32"><path stroke="currentColor" stroke-width=".75" d="M0 16H29M155 16H184"/><g fill="currentColor"><path d="M30 16l3-2 3 2-3 2zm118 0 3-2 3 2-3 2z"/><path id="moons" d="M53 10a6 6 0 1 0 0 12q-7-6 0-12M73 8a8 8 0 0 0 0 16Z"/><circle cx="92" cy="16" r="9"/><use href="#moons" transform="translate(184 0) scale(-1 1)"/></g></svg>'
  } else {
    const count = cards.length,
      open = opened.includes(index),
      all = opened.length === count
    const card = current(),
      position = positions(count)[index]
    const line = `Lá ${index + 1} / ${count} · ${position}`
    const title = open ? card.name : 'Thông điệp hôm nay'
    const sub = open
      ? card.en + ' · ' + (card.reversed ? 'Ngược' : 'Xuôi')
      : deal
        ? 'Đang chia ' + count + ' lá bài…'
        : 'Dành cho Phùng Văn Quyền'
    const meaning = open ? card.meaning : ''
    hit.setAttribute(
      'aria-label',
      all
        ? 'Xem tổng kết'
        : open
          ? 'Đọc lời giải ' + card.name
          : 'Lật lá ' + (index + 1),
    )
    if (!controls.querySelector('.progress')) {
      headline.innerHTML = `<div class="line">${line}</div><h1>${title}</h1><p class="sub">${sub}</p>`
      controls.innerHTML = `<div class="progress" aria-hidden="true">${'<i></i>'.repeat(count)}</div><p class="message" aria-live="polite">${meaning}</p>`
    } else {
      caption($('#headline .line'), line)
      caption($('#headline h1'), title, 35)
      caption($('#headline .sub'), sub, 55)
      caption($('#controls .message'), meaning, 75)
    }
    const progress = controls.querySelector('.progress')
    progress.style.setProperty('--index', index)
    Array.from(progress.children).forEach((dot, i) => {
      dot.classList.toggle('done', opened.includes(i))
      dot.classList.toggle('active', index === i)
    })
  }
  scene(deal)
  if (enter) enter()
}

function valid() {
  return reading && Date.now() < expiry && performance.now() < budget
}
function reset() {
  cancel()
  clearTimeout(dealTimer)
  document.body.classList.remove('dealing')
  clearTimeout(timer)
  reading = null
  rail.reset(0)
  opened = []
  index = 0
  view = 'home'
  blockedUntil = 0
  closePanel(true)
  sheet.replaceChildren()
  paint(false, true)
}
async function sync() {
  const ticket = ++sequence
  if (!valid() && reading) reset()
  const start = performance.now()
  try {
    const res = await fetch('/api/today', {
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
    })
    if (!res.ok) throw Error()
    const next = await res.json()
    if (ticket !== sequence) return
    const remaining = next.expires - next.now - (performance.now() - start)
    if (remaining < 1) {
      reset()
      timer = setTimeout(sync, 350)
      return
    }
    const changed = next.day !== reading?.day
    if (changed && reading) reset()
    if (changed) reading = next
    expiry = Date.now() + remaining
    budget = performance.now() + remaining
    clearTimeout(timer)
    timer = setTimeout(() => {
      reset()
      sync()
    }, remaining)
    if (changed || error) {
      error = false
      paint()
    }
    if (pending) {
      pending = false
      startReading()
    }
  } catch {
    if (ticket !== sequence || valid()) return
    error = true
    pending = false
    reset()
  }
}
function startReading() {
  if (!valid()) {
    pending = true
    if (error || reading) sync()
    else $('#controls').innerHTML = '<p class="message">Đang kết nối…</p>'
    return
  }
  view = 'reading'
  const deal = !opened.length && !reduce
  blockedUntil = performance.now() + (deal ? 1890 : 0)
  paint(deal)
  if (deal) {
    document.body.classList.add('dealing')
    accent()
  }
  if (deal)
    dealTimer = setTimeout(() => {
      document.body.classList.remove('dealing')
      if (view === 'reading' && !opened.length) {
        caption($('#headline .sub'), 'Dành cho Phùng Văn Quyền')
      }
    }, 1890)
}
function show(title, html, kind, direction = 0) {
  const markup =
    '<div class="ornament" aria-hidden="true">✦</div><h2 id="dialogTitle">' +
    title +
    '</h2>' +
    html

  openPanel(markup, kind, direction, reduce)
}
function detail() {
  const c = current()
  show(
    c.name,
    `<div class="sub">${c.en} · ${c.reversed ? 'Ngược' : 'Xuôi'} · ${positions(reading.cards.length)[index]}</div>
 <h3>${c.keyword}</h3><p class="lead">${c.meaning}</p>
 ${['Tình cảm', 'Công việc', 'Tài chính', 'Gợi ý cho Quyền'].map((v, i) => '<h3>' + v + '</h3><p>' + c.notes[i] + '</p>').join('')}`,
    'detail',
  )
}
function total() {
  const cards = reading.cards
  show(
    'Thông điệp cho Quyền',
    `<div class="sub">${dateName(reading.day)} · ${cards.length} lá</div>
 <div class="thumb">${cards.map(({ id, reversed }, i) => `<img draggable="false" data-index="${i}" src="/cards/${id}.webp" style="transform:rotate(${reversed ? 180 : 0}deg)" alt="${interpret(cards[i]).name}">`).join('')}</div>
 ${summary(cards)
   .map(([title, text]) => '<h3>' + title + '</h3><p>' + text + '</p>')
   .join('')}
 <p>Lời bài là gợi ý để bạn tự suy ngẫm.</p>`,
    'total',
  )
}
function home() {
  rail.reset(index)
  clearTimeout(dealTimer)
  document.body.classList.remove('dealing')
  pending = false
  blockedUntil = 0
  view = 'home'
  closePanel(reduce)
  paint()
}
function action(type, n) {
  skipIntro()
  if (type === 'home') {
    home()
    return
  }
  if (
    performance.now() < blockedUntil &&
    (type !== 'go' || document.body.classList.contains('dealing'))
  )
    return
  if (type === 'guide') {
    guide(0)
    return
  }
  if (view === 'home') {
    if (type === 'tap' || type === 'up') startReading()
    return
  }
  if (!valid()) {
    reset()
    sync()
    return
  }
  const count = reading.cards.length
  if (type === 'go') {
    const target = rail.target + distance(n, rail.target, count)
    if (target !== rail.target)
      rail.settle(target, 0, performance.now(), reduce)
    index = ((target % count) + count) % count
  } else if (opened.includes(index)) {
    if (type === 'tap' && opened.length === count) total()
    else detail()
    return
  } else {
    opened = [...opened, index]
    accent()
    blockedUntil = performance.now() + (reduce ? 0 : 340)
  }
  paint()
}

// Each help or preference page behaves like a card: swipe across to browse,
// tap to turn a preference over, swipe down to return to the spread.
let guideIndex = 0
function guide(page, warning = '') {
  const direction = Math.sign(page - guideIndex)
  const level = $('#gl').dataset.level
  const pages = [
    [
      'Quyền Tarot',
      `<div class="settingFace"><img src="/mark.svg" alt="" draggable="false"><p class="lead">Phùng Văn Quyền</p><p>${level ? 'Đồ họa tự động · ' + level : 'Đồ họa nhẹ'}</p>
 <p class="credit">Rider–Waite–Smith · 1909<br>Pamela Colman Smith · Saskia Jansen</p></div>`,
    ],
    ['Giảm chuyển động', '', reduce],
  ]
  if (level && !reduce) {
    pages.push(['Hiển thị FPS', level, showFPS])
    pages.push(['Nghiêng điện thoại', '', motion.active])
  }
  guideIndex = (page + pages.length) % pages.length
  const [name, info, value] = pages[guideIndex]
  const content =
    guideIndex === 0
      ? info
      : `<div class="settingFace"><img src="/mark.svg" alt="" draggable="false"><p class="lead">${value ? 'Đang bật' : 'Đang tắt'}</p><p>${info}</p><p class="tapSetting">${warning}</p></div>`
  show(
    name,
    content +
      '<p class="guideIndex">' +
      (guideIndex + 1) +
      ' / ' +
      pages.length +
      '</p>',
    'guide',
    direction,
  )
}
async function panelTap(target) {
  if (isClosing()) return
  if (panel.dataset.kind !== 'guide') {
    const id = target?.dataset.index
    closePanel(reduce)
    if (id !== undefined) action('go', Number(id))
    return
  }
  if (guideIndex === 0) {
    closePanel(reduce)
    return
  }
  if (guideIndex === 1) {
    reduce = !reduce
    try {
      localStorage.setItem('reduce', String(reduce))
    } catch {}
    if (reduce) {
      rail.reset(index)
      motion.stop()
      blockedUntil = 0
      for (const [el, track] of captions) el.textContent = track.text
      stopCaptions()
    }
    scene()
  } else if (guideIndex === 2) showFPS = !showFPS
  else if (motion.active) motion.stop()
  else {
    let failed = false
    await motion.enable(() => {
      failed = true
      if (panel.open && guideIndex === 3) guide(3, 'Cảm biến không khả dụng.')
    })
    if (failed || !panel.open) return
  }
  meter.hidden = reduce || !showFPS || !updateScene
  guide(guideIndex)
}
function resumeRail() {
  if (!rail.drag) return
  rail.settle(rail.target, 0, performance.now(), reduce)
  wakeRail()
}
function cancel() {
  clearTimeout(hold)
  gesture = null
  resumeRail()
}
// A second finger also cancels any pending card tap, swipe or hold.
function blockPinch(e) {
  cancel()
  if (e.cancelable) e.preventDefault()
}
document.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length > 1) blockPinch(e)
  },
  { passive: false },
)
// Safari also reports native zoom gestures outside the pointer sequence.
for (const event of ['gesturestart', 'gesturechange']) {
  document.addEventListener(event, blockPinch, { passive: false })
}
function down(e) {
  if (!e.isPrimary || e.button !== 0) return
  cancel()
  const el = e.currentTarget
  if (el === hit) skipIntro()
  if (el === panel && e.target === panel) return
  const g = (gesture = {
    x: e.clientX,
    y: e.clientY,
    id: e.pointerId,
    target: e.target,
    el,
    axis: null,
  })
  el.setPointerCapture(e.pointerId)
  if (
    el === hit &&
    view === 'reading' &&
    !document.body.classList.contains('dealing')
  ) {
    const host = $('#gl')
    rail.begin(
      e.clientX,
      e.timeStamp,
      spacing(host.clientWidth, host.clientHeight),
    )
  }
  if (el === hit)
    hold = setTimeout(() => {
      if (gesture === g) {
        cancel()
        action('guide')
      }
    }, 580)
}
function move(e) {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  const dx = Math.abs(e.clientX - g.x),
    dy = Math.abs(e.clientY - g.y)
  if (!g.axis && Math.max(dx, dy) >= 6) {
    g.axis = dx > dy ? 'x' : 'y'
    clearTimeout(hold)
    if (g.axis === 'y') resumeRail()
  }
  if (g.axis === 'x' && rail.drag) {
    rail.move(e.clientX, e.timeStamp)
    wakeRail()
  }
}
function up(e) {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  move(e)
  const dx = e.clientX - g.x,
    dy = e.clientY - g.y
  if (g.axis === 'x' && rail.drag) {
    const target = rail.release(
      e.clientX,
      e.timeStamp,
      performance.now(),
      reduce,
    )
    cancel()
    wakeRail()
    if (distance(target, index, reading.cards.length) !== 0)
      action('go', target)
    return
  }
  if (!g.axis && rail.drag?.caught) {
    // A touch that stops a fast glide must not also turn a card over.
    const nearest = Math.round(rail.position)
    cancel()
    if (nearest !== rail.target) action('go', nearest)
    return
  }
  cancel()
  const tap = Math.max(Math.abs(dx), Math.abs(dy)) < 16
  const horizontal = Math.abs(dx) > Math.abs(dy)
  if (g.el === panel) {
    if (tap) panelTap(g.target)
    else if (panel.dataset.kind === 'guide') {
      if (horizontal && Math.abs(dx) > 28) guide(guideIndex - Math.sign(dx))
      else if (dy > 30) closePanel(reduce)
    }
    return
  }
  if (tap) {
    const rect = hit.getBoundingClientRect(),
      x = (e.clientX - rect.left) / rect.width
    if (view === 'reading' && x < 0.19) action('go', index - 1)
    else if (view === 'reading' && x > 0.81) action('go', index + 1)
    else action('tap')
  } else if (g.axis === 'y' && Math.abs(dy) > 26) action(dy < 0 ? 'up' : 'home')
}
for (const el of [hit, panel]) {
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('lostpointercapture', (e) => {
    if (gesture?.id === e.pointerId) cancel()
  })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
}
hit.onclick = (e) => {
  if (e.detail === 0 && !panel.open) action('tap')
}
panel.oncancel = (event) => {
  event.preventDefault()
  closePanel(reduce)
}
panel.onclose = () => {
  if (!panel.open) {
    sheet.replaceChildren()
    hit.focus({ preventScroll: true })
  }
}
document.addEventListener('keydown', (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    !e.altKey &&
    /^[acx]$/i.test(e.key)
  ) {
    e.preventDefault()
    return
  }
  if (e.repeat) return
  const key = e.key
  if (
    ![
      'ArrowDown',
      'ArrowUp',
      'ArrowLeft',
      'ArrowRight',
      'Enter',
      ' ',
      'Escape',
      'h',
      'H',
    ].includes(key)
  )
    return
  if (panel.open && panel.dataset.kind !== 'guide' && key.startsWith('Arrow'))
    return
  e.preventDefault()
  const dir = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0
  if (panel.open) {
    if (dir) guide(guideIndex + dir)
    else if (key === 'Escape' || key === 'ArrowDown') closePanel(reduce)
    else if (key === 'Enter' || key === ' ') panelTap()
  } else if (dir) action('go', index + dir)
  else if (key === 'h' || key === 'H') action('guide')
  else if (key === 'Escape' || key === 'ArrowDown') action('home')
  else action(key === 'ArrowUp' ? 'up' : 'tap')
})
document.addEventListener('visibilitychange', cancel)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    document.body.style.visibility = 'hidden'
    closePanel(true)
  } else {
    if (!valid()) reset()
    document.body.style.visibility = ''
    sync()
  }
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    document.body.style.visibility = ''
    reset()
    sync()
  }
})
paint()
sync()
