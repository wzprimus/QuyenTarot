import { chromium, devices } from 'playwright-core'
import { strict as assert } from 'node:assert'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const flat of [false, true]) {
    const page = await browser.newPage({
      ...devices['iPhone 12 Pro'],
      viewport: { width: 390, height: 844 },
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript((flat) => {
      if (flat) {
        HTMLCanvasElement.prototype.getContext = () => null
        return
      }
      // Measure the card centers actually submitted to WebGL in CSS pixels.
      const gl = WebGL2RenderingContext.prototype
      const locate = gl.getUniformLocation,
        set = gl.uniformMatrix4fv
      const names = new WeakMap()
      let projectionX
      gl.getUniformLocation = function (program, name) {
        const loc = locate.call(this, program, name)
        if (loc) names.set(loc, name)
        return loc
      }
      window.centers = []
      gl.uniformMatrix4fv = function (loc, transpose, m) {
        if (names.get(loc) === 'projectionMatrix') projectionX = m[0]
        if (names.get(loc) === 'modelViewMatrix' && Math.abs(m[5]) > 30) {
          window.centers.push(((-m[12] / m[14]) * projectionX * innerWidth) / 2)
        }
        return set.call(this, loc, transpose, m)
      }
    }, flat)
    const touch = await page.context().newCDPSession(page)
    const send = (type, x) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x == null ? [] : [{ x, y: 415 }],
      })
    await page.goto(process.env.BASE_URL || 'http://localhost:8080')
    await page.waitForSelector(flat ? '.lite .flatDeck' : '#gl.cosmic')
    await page.tap('#hit')
    await page.waitForTimeout(2200)
    async function measure() {
      return page.evaluate(() => {
        const xs = window.centers
          ? window.centers.slice(
              -document.querySelectorAll('.progress i').length,
            )
          : Array.from(
              document.querySelectorAll('.slide:not([hidden])'),
              (el) => {
                const box = el.getBoundingClientRect()
                return box.left + box.width / 2 - innerWidth / 2
              },
            )
        return xs.sort((a, b) => Math.abs(a) - Math.abs(b))[0]
      })
    }
    await send('touchStart', 195)
    await send('touchMove', 151)
    await page.waitForTimeout(110)
    const dragged = await measure()
    console.log(flat ? '2D' : '3D', '44px drag:', dragged)
    assert.ok(Math.abs(dragged + 44) < 2)
    await send('touchEnd')
    await page.waitForTimeout(680)
    assert.ok(Math.abs(await measure()) < 1)
    assert.equal(
      await page.locator('.progress i').first().getAttribute('class'),
      'active',
    )
    await send('touchStart', 195)
    await send('touchMove', 78)
    await send('touchEnd')
    await page.waitForTimeout(660)
    assert.ok(Math.abs(await measure()) < 1)
    assert.equal(
      await page.locator('.progress i').nth(1).getAttribute('class'),
      'active',
    )
    await send('touchStart', 200)
    await send('touchMove', 105)
    await send('touchCancel')
    await page.waitForTimeout(660)
    assert.ok(Math.abs(await measure()) < 1)
    assert.equal(
      await page.locator('.progress i').nth(1).getAttribute('class'),
      'active',
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
