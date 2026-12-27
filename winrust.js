// The race on the WinRust page.
import { $, calm, nap } from './rooms.js'

const go = $('#w-go'), OURS = 45, THEIRS = 8340
let running = false
go.addEventListener('click', async () => {
  if (running) return
  running = true; go.disabled = true
  const start = performance.now()
  const lane = (name, took) => new Promise((done) => {
    const bar = $('#w-' + name), time = $(`#w-${name}-t`)
    const tick = () => {
      const t = Math.min(took, performance.now() - start)
      if (!calm || t === took) bar.style.setProperty('--w', t / took * 100 + '%')
      time.textContent = `${Math.round(t).toLocaleString('en')} ms`
      if (t < took) requestAnimationFrame(tick); else done()
    }
    tick()
  })
  go.textContent = 'Searching…'
  await lane('ours', OURS)
  go.textContent = 'WinRust is done'
  await lane('theirs', THEIRS)
  go.textContent = 'Again'
  await nap(200)
  go.disabled = false; running = false
})
