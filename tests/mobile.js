import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
const base = process.env.BASE_URL || 'http://localhost:8080'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
mkdirSync('.work', { recursive: true })
async function pageFor(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1.5,
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  p.setDefaultTimeout(8000)
  return p
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function snap(p, name) {
  await sleep(700)
  await p.screenshot({ path: '.work/' + name + '.png', scale: 'css' })
  const overflow = await p.evaluate(
    () =>
      document.documentElement.scrollWidth > innerWidth ||
      document.documentElement.scrollHeight > innerHeight + 2,
  )
  assert.ok(!overflow, 'overflow ' + name)
  assert.doesNotMatch(
    await p.locator('body').innerText(),
    /chạm để|vuốt (lên|xuống|ngang|sang)|nhấn giữ|chạm vào/i,
    name,
  )
}
function fixture(n, day = '2026-12-25', length = 100000) {
  const now = Date.now()
  return {
    now,
    expires: now + length,
    day,
    cards: Array.from({ length: n }, (_, i) => ({
      id: [10, 2, 12, 65, 32, 58, 0, 21, 66, 77][i],
      reversed: i % 2 === 1,
    })),
  }
}
async function swipe(p, id, dx, dy) {
  const box = await p.locator(id).boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 7 })
  await p.mouse.up()
}
async function pinch(page, y) {
  const session = await page.context().newCDPSession(page)
  const send = (type, radius) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: radius
        ? [-1, 1].map((side, id) => ({
            x: 195 + side * radius,
            y,
            id,
          }))
        : [],
    })
  try {
    await send('touchStart', 28)
    for (const r of [42, 56, 72, 96, 120, 148]) await send('touchMove', r)
    assert.equal(await page.evaluate(() => visualViewport.scale), 1)
    for (const r of [120, 96, 72, 56, 42, 28]) await send('touchMove', r)
    await send('touchEnd', 0)
    await sleep(100)
    assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  } finally {
    await session.detach()
  }
}
try {
  const p = await pageFor(390, 844)
  await p.goto(base, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('#welcome')
  await p.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (animation.effect.target.closest('#welcome, #frame')) {
        animation.pause()
        animation.currentTime = 920
      }
    }
  })
  assert.equal(await p.locator('.salute').innerText(), 'Chào Quyền')
  await p.screenshot({ path: '.work/intro.png', scale: 'css' })
  await p.evaluate(() => {
    for (const animation of document.getAnimations())
      if (animation.playState === 'paused') animation.play()
  })
  await p.waitForSelector('#welcome', { state: 'detached' })
  await snap(p, 'today')
  const temple = p.locator('#temple')
  const stars = p.locator('.constellations')
  assert.match(
    await temple.evaluate((el) => getComputedStyle(el).backgroundImage),
    /temple\.webp/,
  )
  const initialSky = await stars.evaluate(
    (el) => getComputedStyle(el).transform,
  )
  await p.waitForTimeout(160)
  assert.notEqual(
    await stars.evaluate((el) => getComputedStyle(el).transform),
    initialSky,
  )
  await pinch(p, 120)
  await pinch(p, 422)
  assert.ok(await p.locator('.phases').isVisible())
  assert.equal(await p.locator('button').count(), 0)
  assert.equal(await p.locator('#gl.cosmic canvas').count(), 1)
  await p.tap('#hit')
  await snap(p, 'orbit')
  await sleep(1340)
  await p.tap('#hit')
  await snap(p, 'first')
  await swipe(p, '#hit', 0, -96)
  await p.waitForSelector('#panel[open]')
  await snap(p, 'notes')
  assert.equal(
    await stars.evaluate((el) => getComputedStyle(el).animationPlayState),
    'paused',
  )
  await pinch(p, 422)
  assert.ok(await p.locator('#panel[open]').isVisible())
  await p.tap('#sheet h2')
  await p.waitForSelector('#panel[open]', { state: 'hidden' })
  assert.equal(
    await stars.evaluate((el) => getComputedStyle(el).animationPlayState),
    'running',
  )
  await swipe(p, '#hit', -120, 0)
  await sleep(660)
  await p.tap('#hit')
  await snap(p, 'second')
  assert.match(await p.locator('.line').innerText(), /2/)
  await swipe(p, '#hit', 0, 86)
  assert.ok(await p.locator('.phases').isVisible())
  const rect = await p.locator('#hit').boundingBox()
  await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await p.mouse.down()
  await sleep(700)
  await p.mouse.up()
  await p.waitForSelector('#panel[open]')
  await p.waitForTimeout(400)
  await swipe(p, '#sheet', -100, 0)
  assert.match(await p.locator('#dialogTitle').innerText(), /Giảm chuyển động/)
  await swipe(p, '#sheet', -100, 0)
  assert.match(await p.locator('#dialogTitle').innerText(), /Hiển thị FPS/)
  await p.tap('#sheet')
  await swipe(p, '#sheet', 0, 90)
  await p.waitForSelector('#meter:visible')
  await p.waitForFunction(
    () => Number(document.querySelector('#gl').dataset.fps) > 0,
  )
  await p.close()
  for (const [n, width, height] of [
    [5, 320, 580],
    [10, 430, 932],
  ]) {
    const q = await pageFor(width, height)
    await q.emulateMedia({ reducedMotion: 'reduce' })
    if (n === 5)
      await q.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null
      })
    let midnight = false
    await q.route('**/api/today', (route) =>
      route.fulfill({
        json: fixture(n, midnight ? '2026-12-26' : '2026-12-25'),
      }),
    )
    await q.goto(base, { waitUntil: 'networkidle' })
    assert.equal(await q.locator('#welcome').count(), 0)
    await snap(q, 'home' + n)
    assert.equal(
      await q
        .locator('#temple')
        .evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    )
    await q.tap('#hit')
    assert.equal(await q.locator('.progress i').count(), n)
    for (let i = 0; i < n; i++) {
      await q.tap('#hit')
      assert.equal(await q.locator('.progress .done').count(), i + 1)
      if (!i) await snap(q, 'small' + n)
      if (i < n - 1) await swipe(q, '#hit', -100, 0)
    }
    await q.tap('#hit')
    await q.waitForSelector('#panel[open]')
    await snap(q, 'summary' + n)
    const touch = await q.context().newCDPSession(q)
    for (let i = 0; i <= 10; i++) {
      await touch.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: width / 2, y: height * 0.6 - i * 12 }],
      })
    }
    await q.waitForFunction(
      () => document.querySelector('#sheet').scrollTop > 0,
    )
    await q.waitForTimeout(150)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await touch.detach()
    await q.locator('#sheet').evaluate((el) => (el.scrollTop = 0))
    await q.locator('.thumb img').first().tap()
    await q.waitForSelector('#panel[open]', { state: 'hidden' })
    await swipe(q, '#hit', 0, -85)
    await q.waitForSelector('#panel[open]')
    await q.tap('#sheet h2')
    await swipe(q, '#hit', 0, 90)
    assert.match(await q.locator('#hit').getAttribute('aria-label'), /Xem lại/)
    midnight = true
    await q.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    )
    await q.waitForFunction(() =>
      document
        .querySelector('#hit')
        .getAttribute('aria-label')
        .includes('Rút bài'),
    )
    await q.close()
    console.log('OK', n, 'cards')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
