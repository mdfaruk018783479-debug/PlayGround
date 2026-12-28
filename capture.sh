#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname -- "$0")"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR for capture evidence}"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node --input-type=module <<'NODE'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const url = process.env.CAPTURE_URL
const output = process.env.CAPTURE_DIR
const require = createRequire('/home/runner/.local/share/omgithub-playwright/package.json')
const { chromium } = require('playwright')
const transient = (error, message) => Object.assign(new Error(message || error?.message || String(error)), { exitCode: 75 })
let browser
let exitCode = 0
try {
  mkdirSync(output, { recursive: true })
  browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    headless: true,
    timeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  }).catch(error => { throw transient(error, `Could not launch capture browser: ${error.message}`) })

  for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }).catch(error => {
      throw transient(error, `Could not create ${name} page: ${error.message}`)
    })
    page.setDefaultTimeout(20000)
    const pageErrors = []
    const badResponses = []
    const origin = new URL(url).origin
    page.on('pageerror', error => pageErrors.push(error.message))
    page.on('response', response => {
      if (response.status() >= 400 && new URL(response.url()).origin === origin) {
        badResponses.push(`${response.status()} ${response.url()}`)
      }
    })

    let response
    try {
      response = await page.goto(url, { waitUntil: 'load', timeout: 45000 })
    } catch (error) {
      await page.close().catch(() => {})
      throw transient(error, `Navigation failed for ${name}: ${error.message}`)
    }
    if (!response?.ok()) {
      const status = response?.status()
      await page.close().catch(() => {})
      const isTemporary = !status || [408, 429, 500, 502, 503, 504].includes(status)
      throw Object.assign(new Error(`Preview returned HTTP ${status ?? 'no response'} for ${name}`), { exitCode: isTemporary ? 75 : 1 })
    }

    try {
      await page.locator('#overlay .panel h1').waitFor({ state: 'visible', timeout: 15000 })
    } catch {
      await page.close().catch(() => {})
      throw new Error(`Game title did not render in ${name} view`)
    }
    const title = await page.locator('#overlay .panel h1').innerText()
    if (!title.includes('Bangladesh') || !(await page.locator('#start').isVisible())) {
      await page.close().catch(() => {})
      throw new Error(`Expected Bangladesh Trail start screen in ${name} view; saw “${title}”`)
    }

    await page.locator('#start').click()
    try {
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#c')
        const overlay = document.querySelector('#overlay')
        if (!canvas || !overlay?.classList.contains('hidden') || canvas.width < 2 || canvas.height < 2) return false
        const pixel = canvas.getContext('2d').getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height * 0.8), 1, 1).data
        return pixel[3] > 0 && document.querySelector('#speed')?.textContent.includes('km/h')
      }, { timeout: 10000 })
    } catch {
      await page.close().catch(() => {})
      throw new Error(`Gameplay canvas did not render after starting in ${name} view`)
    }
    await page.waitForTimeout(900)
    if (pageErrors.length || badResponses.length) {
      await page.close().catch(() => {})
      throw new Error(`Rendering defects in ${name} view: ${[...pageErrors, ...badResponses].join('; ')}`)
    }
    try {
      await page.screenshot({ path: join(output, `final-${name}.png`), fullPage: false, timeout: 30000 })
    } catch (error) {
      await page.close().catch(() => {})
      throw transient(error, `Screenshot failed for ${name}: ${error.message}`)
    }
    console.log(`Captured rendered ${name} gameplay (${width}x${height}) at ${join(output, `final-${name}.png`)}`)
    await page.close()
  }
} catch (error) {
  console.error(error)
  exitCode = error.exitCode || 1
} finally {
  if (browser) {
    try { await browser.close() }
    catch (error) { console.error(`Browser cleanup failed: ${error.message}`); exitCode ||= 75 }
  }
}
process.exitCode = exitCode
NODE
