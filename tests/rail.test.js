import { strict as assert } from 'node:assert'
import test from 'node:test'
import { CardRail, distance, spacing } from '../src/rail.js'

test('drag is one to one through the adjacent card at different phone sizes', () => {
  for (const [w, h] of [
    [320, 360],
    [390, 560],
    [430, 640],
  ]) {
    const step = spacing(w, h)
    const r = new CardRail()
    r.begin(230, 0, step)
    for (const dx of [14, 35, 105, 40, -45]) {
      r.move(230 - dx, 45)
      assert.ok(Math.abs(r.sample(50) * step - dx) < 0.01)
    }
    r.move(230 - step * 2, 68)
    assert.ok(r.position > 1 && r.position < 1.2)
  }
})
test('a short flick coasts forward but a slow drag or pause returns to center', () => {
  const r = new CardRail()
  r.begin(200, 0, 200)
  r.move(164, 30)
  assert.equal(r.release(164, 40, 40), 1)
  assert.ok(r.sample(60) > 0.18 && r.position < 1)
  assert.equal(r.sample(720), 1)
  r.begin(164, 800, 200)
  r.move(200, 835)
  assert.equal(r.release(200, 970, 970), 1)
  assert.equal(r.sample(1700), 1)
  r.begin(164, 1800, 200)
  assert.equal(r.release(200, 2190, 2190), 1)
})
test('a second gesture catches the current frame and can reverse it', () => {
  const r = new CardRail()
  r.begin(205, 0, 200)
  r.release(102, 60, 60)
  const caught = r.sample(130)
  r.begin(145, 135, 200)
  assert.equal(r.drag.caught, true)
  assert.equal(r.sample(260), caught)
  r.move(195, 295)
  assert.equal(r.position, caught - 0.25)
  assert.equal(r.release(215, 315, 315), 0)
  assert.equal(r.sample(960), 0)
})
test('a quick reversal before release cancels the initial flick', () => {
  const r = new CardRail()
  r.begin(210, 0, 200)
  r.move(85, 45)
  r.move(114, 63)
  assert.equal(r.release(137, 87, 87), 0)
  assert.ok(r.sample(104) < 0.365)
  assert.equal(r.sample(800), 0)
})
test('settling is independent of frame rate and reduced motion snaps immediately', () => {
  const values = [30, 60, 120].map((fps) => {
    const r = new CardRail()
    r.settle(1, 2, 0)
    for (let ms = 0; ms < 200; ms += 1000 / fps) r.sample(ms)
    const mid = r.sample(200)
    r.settle(2, 0, 201, true)
    assert.equal(r.position, 2)
    assert.equal(r.spring, null)
    return mid
  })
  assert.equal(new Set(values).size, 1)
  for (const n of [5, 10]) {
    assert.equal(distance(0, n - 1, n), 1)
    assert.equal(distance(n - 1, 0, n), -1)
  }
})
