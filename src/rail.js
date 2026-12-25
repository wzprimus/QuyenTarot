// Continuous position in card widths. Only the displayed index wraps.
export function distance(i, position, count) {
  const delta = i - position
  return delta - count * Math.round(delta / count)
}

export function spacing(width, height) {
  const unit = Math.min(width * 0.347, height * 0.332, 208)
  const camera = height / (2 * Math.tan(Math.PI / 10))
  return (1.55 * unit * camera) / (camera + 0.4 * unit)
}

export class CardRail {
  constructor() {
    this.reset(0)
  }
  reset(index) {
    this.position = this.target = index
    this.spring = this.drag = null
  }
  sample(now) {
    const s = this.spring
    if (!s) return this.position
    // Exact critically damped spring. No frame-rate-dependent integration.
    const t = Math.max(0, now - s.start) / 1000
    const omega = 17
    const offset =
      (s.offset + (s.velocity + omega * s.offset) * t) * Math.exp(-omega * t)
    this.position = this.target + offset
    if (t > 0.62 || (t > 0.15 && Math.abs(offset) < 0.0005)) {
      this.position = this.target
      this.spring = null
    }
    return this.position
  }
  settle(target, velocity, now, instant) {
    this.drag = null
    if (instant || (target === this.position && !velocity)) {
      this.reset(target)
      return
    }
    const offset = this.position - target
    const limit = Math.min(10, 17 * Math.abs(offset) + 2)
    this.target = target
    this.spring = {
      start: now,
      offset,
      velocity: Math.max(-limit, Math.min(limit, velocity)),
    }
  }
  begin(x, time, step) {
    // Pick up at the last rendered position, even during a snap.
    const caught =
      this.spring?.flick && Math.abs(this.position - this.target) > 0.12
    this.spring = null
    this.drag = {
      origin: this.position,
      step,
      x,
      samples: [{ x, time }],
      caught,
    }
  }
  move(x, time) {
    const { origin, step, samples, x: start } = this.drag
    const delta = (start - x) / step
    // Track the finger 1:1 through a full card, then resist over-drag.
    const extra = Math.max(0, Math.abs(delta) - 1)
    this.position =
      origin +
      (extra ? Math.sign(delta) * (1 + extra / (1 + 5 * extra)) : delta)
    // On a change of direction, only carry the final stroke into the snap.
    const last = samples.at(-1)
    if (
      Math.abs(x - last.x) > 2 &&
      (x - last.x) * (last.x - samples[0].x) < 0
    ) {
      samples.splice(0, samples.length - 1)
    }
    if (time !== last.time || x !== last.x) samples.push({ x, time })
    while (samples.length > 1 && time - samples[0].time > 90) samples.shift()
  }
  release(x, time, now, instant) {
    this.move(x, time)
    const { samples, step, origin } = this.drag
    const first = samples[0]
    const velocity =
      ((first.x - x) * 1000) / (Math.max(16, time - first.time) * step)
    const travel = this.position - origin
    const projected =
      this.position + Math.max(-0.72, Math.min(0.72, velocity * 0.145))
    const delta = projected - this.target
    let target = this.target
    // Braking can cancel a turn, but cannot jump to the opposite side
    // unless the finger has actually crossed its starting point.
    if (
      Math.abs(delta) >= 0.35 &&
      Math.abs(travel) * step >= 14 &&
      Math.sign(delta) === Math.sign(travel)
    ) {
      target += Math.sign(delta)
    }
    this.settle(target, velocity, now, instant)
    if (this.spring) this.spring.flick = true
    return target
  }
}
