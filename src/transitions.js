const ease = 'cubic-bezier(.22,.68,.23,1)'
const glide = 'cubic-bezier(.38,0,.18,1)'
const frame = document.querySelector('#frame')
const stage = document.querySelector('#stage')
const wheel = document.querySelector('#wheel')
const panel = document.querySelector('#panel')
const sheet = document.querySelector('#sheet')
const veil = document.querySelector('#veil')
let leaving, closing

function animate(
  el,
  frames,
  duration,
  delay = 0,
  easing = ease,
  fill = 'backwards',
) {
  return el.animate(frames, { duration, delay, easing, fill })
}

// Keep the old labels at their exact positions while the grid reflows once.
// The background and WebGL canvas stay live throughout the transition.
export function switchLayout(home, instant) {
  leaving?.remove()
  if (instant || !stage.animate) return
  const labels = [
    document.querySelector('#headline'),
    document.querySelector('#controls'),
  ]
  const frameBox = frame.getBoundingClientRect()
  const scale = frameBox.width / frame.offsetWidth
  const center = () => {
    const box = stage.getBoundingClientRect()
    return (box.top + box.height / 2) / scale
  }
  const previous = center()
  const previousWheel = wheel.getBoundingClientRect().width / scale
  stage.getAnimations().forEach((a) => a.cancel())
  wheel
    .getAnimations()
    .filter((a) => a.id === 'resizeWheel')
    .forEach((a) => a.cancel())
  const layer = document.createElement('div')
  layer.className = 'departing'
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  for (const el of labels) {
    const opacity = Number(getComputedStyle(el).opacity)
    for (const child of el.children) {
      const copy = child.cloneNode(true)
      const css = getComputedStyle(child)
      const box = child.getBoundingClientRect()
      Object.assign(copy.style, {
        position: 'absolute',
        top: (box.top - frameBox.top) / scale + 'px',
        left: (box.left - frameBox.left) / scale + 'px',
        width: box.width / scale + 'px',
        height: box.height / scale + 'px',
        fontSize: css.fontSize,
        letterSpacing: css.letterSpacing,
        margin: '0',
        opacity: opacity * Number(css.opacity),
      })
      layer.append(copy)
    }
  }
  leaving = layer
  frame.append(layer)
  const direction = home ? -1 : 1
  animate(
    layer,
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: `translateY(${-direction * 8}px)` },
    ],
    205,
    0,
    'ease-in-out',
    'both',
  ).onfinish = () => {
    layer.remove()
    if (leaving === layer) leaving = null
  }

  return () => {
    for (const [i, el] of labels.entries()) {
      el.getAnimations().forEach((animation) => animation.cancel())
      animate(
        el,
        [
          {
            opacity: 0,
            transform: `translateY(${direction * (i ? -8 : 8)}px)`,
          },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        410,
        145 + i * 45,
      )
    }
    const offset = previous - center()
    const ratio = previousWheel / wheel.offsetWidth
    if (Number.isFinite(ratio)) {
      animate(
        wheel,
        [
          { transform: `translate(-50%, -50%) scale(${ratio})` },
          { transform: 'translate(-50%, -50%) scale(1)' },
        ],
        590,
        0,
        glide,
      ).id = 'resizeWheel'
    }
    animate(
      stage,
      [
        { transform: `translateY(${offset}px)` },
        { transform: 'translateY(0)' },
      ],
      590,
      0,
      glide,
    )
  }
}

// In 2D mode retain the previous layer while the incoming image settles.
export function flatDeck(host, html, key, instant) {
  const previous = host.lastElementChild
  if (previous?.dataset.key === key) return
  const deck = document.createElement('div')
  deck.dataset.key = key
  deck.className = 'flatDeck'
  deck.innerHTML = html
  if (!previous || instant || !host.animate) {
    host.replaceChildren(deck)
    return
  }
  while (host.firstElementChild !== previous) host.firstElementChild.remove()
  const direction =
    Math.sign(
      Number(key.split(':')[0]) - Number(previous.dataset.key.split(':')[0]),
    ) || 0
  const style = getComputedStyle(previous)
  const from = { opacity: style.opacity, transform: style.transform }
  previous.getAnimations().forEach((a) => a.cancel())
  host.append(deck)
  animate(
    previous,
    [
      from,
      { opacity: 0, transform: `translateX(${-direction * 24}%) scale(.93)` },
    ],
    300,
    0,
    'ease-in-out',
    'both',
  ).onfinish = () => previous.remove()
  animate(
    deck,
    [
      { opacity: 0, transform: `translateX(${direction * 22}%) scale(.94)` },
      { opacity: 1, transform: 'translateX(0) scale(1)' },
    ],
    390,
    100,
  )
}

export function openPanel(markup, kind, direction, instant) {
  if (closing) return
  const wasOpen = panel.open
  const old = sheet.firstElementChild
  const animateChange = !instant && !!panel.animate
  sheet.innerHTML = '<div class="page">' + markup + '</div>'
  panel.dataset.kind = kind
  if (!wasOpen) {
    panel.showModal()
    veil.classList.add('visible')
  }
  sheet.scrollTop = 0
  sheet.focus({ preventScroll: true })
  if (!animateChange) return
  if (!wasOpen) {
    animate(
      panel,
      [
        {
          opacity: 0,
          transform:
            'perspective(950px) translateY(24px) rotateX(-7deg) scale(.94)',
        },
        {
          opacity: 1,
          transform: 'perspective(950px) translateY(0) rotateX(0) scale(1)',
        },
      ],
      390,
    )
    return
  }
  // The old page stays out of the accessibility tree and cannot catch taps.
  if (old) {
    old.querySelector('h2')?.removeAttribute('id')
    old.inert = true
    old.setAttribute('aria-hidden', 'true')
    old.classList.add('outgoing')
    sheet.append(old)
    const style = getComputedStyle(old)
    const from = { opacity: style.opacity, transform: style.transform }
    old.getAnimations().forEach((a) => a.cancel())
    animate(
      old,
      [from, { opacity: 0, transform: `translateX(${-direction * 34}px)` }],
      175,
      0,
      'ease-in-out',
      'both',
    ).onfinish = () => old.remove()
  }
  animate(
    sheet.firstElementChild,
    [
      { opacity: 0, transform: `translateX(${direction * 36}px)` },
      { opacity: 1, transform: 'translateX(0)' },
    ],
    290,
    105,
  )
}

export function closePanel(instant = false) {
  veil.classList.remove('visible')
  if (!panel.open) return
  if (instant || !panel.animate) {
    closing?.cancel()
    closing = null
    panel.close()
    return
  }
  if (closing) return
  const style = getComputedStyle(panel)
  const from = { opacity: style.opacity, transform: style.transform }
  panel.getAnimations().forEach((a) => a.cancel())
  closing = animate(
    panel,
    [from, { opacity: 0, transform: 'translateY(18px) scale(.96)' }],
    235,
    0,
    'ease-in-out',
    'both',
  )
  const finished = closing
  finished.onfinish = () => {
    if (closing !== finished) return
    closing = null
    panel.close()
    finished.cancel()
  }
}

export function isClosing() {
  return !!closing
}
