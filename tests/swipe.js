import { chromium, devices } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { interpret } from '../src/reading.js'

const browser = await chromium.launch({ channel: 'chrome' })
const cards = [25, 43, 60, 7, 12].map((id, i) => ({ id, reversed: i < 2 }))
try {
  const page = await browser.newPage({
    ...devices['iPhone 12 Pro'],
    viewport: { width: 390, height: 844 },
    locale: 'vi-VN',
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.route('**/api/today', (route) => {
    const now = Date.now()
    return route.fulfill({
      json: { now, expires: now + 120000, day: '2026-12-25', cards },
    })
  })
  await page.goto(process.env.BASE_URL || 'http://localhost:8080')
  await page.addStyleTag({ content: ':root{--top:47px;--bottom:34px}' })
  await page.waitForSelector('#gl.cosmic canvas', { timeout: 8000 })
  await page.tap('#hit')
  await page.waitForSelector('.progress:visible')
  await page.waitForTimeout(2200)
  const samples = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    return gl.getParameter(gl.SAMPLES)
  })
  console.log('WebGL samples', samples)
  const press = (key) => page.keyboard.press(key)
  const touch = await page.context().newCDPSession(page)
  async function swipe(direction) {
    for (let i = 0; i <= 5; i++) {
      await touch.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: 195 + direction * i * 21, y: 415 }],
      })
    }
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  }
  const title = page.locator('#headline h1')
  const message = page.locator('#controls .message')
  const progress = page.locator('.progress')
  const location = await progress.boundingBox()
  const heading = await title.elementHandle()
  const dots = await progress.elementHandle()
  // Moving between two face-down cards should leave the heading alone.
  await press('ArrowRight')
  assert.ok(await heading.evaluate((h) => h.isConnected && !h.getAnimations().length))
  await press('ArrowLeft')
  for (let i = 0; i < 3; i++) {
    if (i) await press('ArrowRight')
    await page.tap('#hit')
    await page.waitForTimeout(720)
    assert.equal(await title.innerText(), interpret(cards[i]).name)
  }
  await swipe(1)
  assert.equal(await title.innerText(), interpret(cards[2]).name)
  await page.waitForTimeout(900)
  assert.equal(await title.innerText(), interpret(cards[1]).name)
  assert.equal(await message.innerText(), interpret(cards[1]).meaning)
  mkdirSync('.work', { recursive: true })
  await page.screenshot({ path: '.work/swipe.png' })
  for (const direction of [1, -1, -1, 1]) {
    await swipe(direction)
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(800)
  assert.equal(await title.innerText(), interpret(cards[1]).name)
  assert.equal(await message.innerText(), interpret(cards[1]).meaning)
  assert.ok(await dots.evaluate((el) => el.isConnected))
  assert.deepEqual(await progress.boundingBox(), location)
  assert.ok(await heading.evaluate((h) => h.isConnected && !h.getAnimations().length))
  assert.deepEqual(errors, [])
  console.log('OK stable heading, progress, rapid changes and final caption')
} finally {
  await browser.close()
}
