// A second depth plane inside the arch, independent of the card renderer.
// Stable positions keep the constellations intact across route changes.
export function temple(hit, host) {
  const hall = document.querySelector('#temple')
  const stars = hall.querySelector('.constellations')
  let seed = 78
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const groups = [[], [], []]
  for (let i = 0; i < 115; i++) {
    const x = Math.round(random() * 420)
    const y = Math.round(random() * 640)
    const light = (0.3 + random() * 0.67).toFixed(2)
    const point =
      i % 16 === 0
        ? `<path transform="translate(${x} ${y})" d="M0-5 .8-.8 4 0 .8.8 0 5-.8.8-4 0-.8-.8Z"/>`
        : `<circle cx="${x}" cy="${y}" r="${(0.35 + random() * 0.76).toFixed(2)}" opacity="${light}"/>`
    groups[i % groups.length].push(point)
  }
  stars.innerHTML = `<svg viewBox="0 0 420 640" preserveAspectRatio="none">${groups.map((g) => '<g>' + g.join('') + '</g>').join('')}</svg>`

  // Let the temple follow changes in viewpoint much less than the cards.
  let anchor = null
  function shift(x, y) {
    if (document.body.classList.contains('reduced') || document.hidden) return
    hall.style.setProperty('--parallax-x', x + 'px')
    hall.style.setProperty('--parallax-y', y + 'px')
  }
  host.addEventListener('tilt', ({ detail }) => {
    if (anchor === null) shift(-detail.x * 12, -detail.y * 10)
  })
  hit.addEventListener('pointerdown', (e) => {
    if (e.isPrimary && document.body.classList.contains('reading'))
      anchor = e.clientX
  })
  hit.addEventListener('pointermove', (e) => {
    if (e.isPrimary && anchor !== null) {
      shift(Math.max(-5, Math.min(5, (e.clientX - anchor) * 0.032)), 0)
    }
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    hit.addEventListener(event, (e) => {
      if (!e.isPrimary || anchor === null) return
      anchor = null
      shift(0, 0)
    })
  }
}
