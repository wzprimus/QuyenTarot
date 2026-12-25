import { chromium, devices } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { interpret } from '../src/reading.js'

const browser = await chromium.launch({ channel: 'chrome' })
const base = process.env.BASE_URL || 'http://localhost:8080'
const cards = Array.from({ length: 10 }, (_, id) => ({
  id,
  reversed: !!(id % 2),
}))
mkdirSync('.work', { recursive: true })
try {
  for (const flat of [false, true]) {
    const p = await browser.newPage({
      ...devices['iPhone 12 Pro'],
      locale: 'vi-VN',
    })
    const errors = []
    p.on('pageerror', (error) => errors.push(error.message))
    p.setDefaultTimeout(5500)
    if (flat)
      await p.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null
      })
    await p.route('**/api/today', (route) => {
      const now = Date.now()
      return route.fulfill({
        json: { now, expires: now + 120000, day: '2026-12-25', cards },
      })
    })
    await p.goto(base)
    const key = (name) => p.keyboard.press(name)
    const wait = (ms) => p.waitForTimeout(ms)
    const dialog = p.locator('#panel[open]')
    const closed = () => dialog.waitFor({ state: 'hidden' })
    const animated = (selector) =>
      p.waitForFunction(
        (s) =>
          document
            .querySelector(s)
            ?.getAnimations()
            .some((a) => a.playState === 'running'),
        selector,
      )
    const clean = async () => {
      await p.waitForSelector(
        '.departing,.outgoing,#panel[open],#veil.visible',
        { state: 'detached' },
      )
      assert.equal(
        await p
          .locator('#frame')
          .evaluate((el) => getComputedStyle(el).opacity),
        '1',
      )
      assert.equal(await p.locator('#sheet').innerText(), '')
    }
    await p.waitForSelector(flat ? '.lite .flatDeck' : '#gl.cosmic')
    await wait(2350)
    await key('Enter')
    await animated('#stage')
    await wait(1950)
    await key('ArrowLeft')
    await wait(675)
    await key('Enter')
    await wait(680)
    assert.equal(
      await p.locator('#headline h1').innerText(),
      interpret(cards[9]).name,
    )
    await key('Enter')
    await animated('#panel')
    await key('Escape')
    await closed()
    await key('Enter')
    await wait(420)
    assert.ok(await p.locator('#veil.visible').count())
    await p.tap('#sheet h2')
    await animated('#panel')
    await closed()
    await key('Escape')
    await animated('#headline')
    await wait(675)
    await clean()
    await key('h')
    await wait(430)
    await key('ArrowRight')
    await animated('.page:not(.outgoing)')
    await wait(435)
    assert.equal(
      await p.locator('#dialogTitle').innerText(),
      'Giảm chuyển động',
    )
    await p.screenshot({ path: '.work/settings.png', scale: 'css' })
    await key('ArrowLeft')
    await key('ArrowRight')
    await key('Escape')
    await closed()
    await key('Enter')
    await wait(675)
    assert.equal(
      await p.locator('#headline h1').innerText(),
      interpret(cards[9]).name,
    )
    await clean()
    for (let i = 0; i < 9; i++) {
      await key('ArrowRight')
      await key('Enter')
      await wait(380)
    }
    await key('Enter')
    await animated('#panel')
    await wait(430)
    assert.equal(await p.locator('.thumb img').count(), 10)
    await p.locator('.thumb img').first().tap()
    await closed()
    await wait(550)
    assert.equal(
      await p.locator('#headline h1').innerText(),
      interpret(cards[0]).name,
    )
    await clean()
    assert.deepEqual(errors, [])
    console.log(
      'OK transitions, interrupted close, settings, last card and summary',
      flat ? '2D' : '3D',
    )
    await p.close()
  }
} finally {
  await browser.close()
}
