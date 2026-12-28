// Connects the city and the speakers to the page. What they do is written in Blood, in src.
export const $ = (q, el = document) => el.querySelector(q)
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const nap = (ms) => new Promise((r) => setTimeout(r, ms))

export async function load(name) {
  const r = await fetch(`/${name}.wasm`)
  const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), {})
  instance.exports.__wasm_call_ctors?.()
  return instance.exports
}
export const room = (e, bytes) => {
  const at = e.blood_alloc(bytes, 16) >>> 0
  if (!at) throw Error('out of memory')
  new Uint8Array(e.memory.buffer, at, bytes).fill(0)
  return at
}
// Runs `start` once, shortly before someone gets there. What can't start, leaves.
export const soon = (el, start) => el && new IntersectionObserver((list, me) => {
  if (list.some((x) => x.isIntersecting)) { me.disconnect(); start().catch((x) => { console.error(x); el.closest('.window, .tekk, .game').hidden = true }) }
}, { rootMargin: '700px' }).observe(el)
export const watch = (el, tell, threshold = 0) => new IntersectionObserver((l) => tell(l.at(-1).isIntersecting), { threshold }).observe(el)

// The window.
soon($('#city'), async () => {
  const e = await load('city'), canvas = $('#city'), ctx = canvas.getContext('2d'), BEADS = 630
  let W, H, n, at, sizes, image, info, live = false, near = false, hand = 0, total = 0, clock = 0
  const word = () => { const u = Math.min(H * 0.2, W * 0.22); return [W * 0.5 - u * 1.55, H * 0.64, u] }
  const write = (a, b) => e.city_hola(at.info, at.fog, n, at.beads, BEADS, ...word(), a, b)
  const paint = () => {
    e.city_paint(at.info, at.sharp, n * 3, at.blur, n * 3, at.mask, n, at.fog, n, at.beads, BEADS, at.px, n)
    ctx.putImageData(image, 0, 0)
  }
  const step = (dt) => e.city_step(at.info, at.fog, n, at.goal, n, at.beads, BEADS, dt)
  // The heavy part runs in city.js, on its own thread. Browsers that can't do that build it here.
  const plan = (sizes, info, unit) => new Promise((done, fail) => {
    const w = new Worker('/city.js')
    w.onmessage = (ev) => { w.terminate(); done(ev.data) }
    w.onerror = (ev) => { w.terminate(); fail(ev) }
    w.postMessage({ sizes, info, unit })
  }).catch(() => null)
  let turn = 0
  async function build() {
    const mine = ++turn
    const b = canvas.getBoundingClientRect(), big = Math.min(1, Math.sqrt(470000 / (b.width * b.height * devicePixelRatio ** 2))) * devicePixelRatio
    const w = Math.round(b.width * big), h = Math.round(b.height * big), size = w * h
    const next = { info: 48, sharp: size * 12, blur: size * 12, line: Math.max(w, h) * 4, mask: size, fog: size * 4, goal: size * 4, beads: BEADS * 24, px: size * 4 }
    const first = [w, h, (Math.random() * 4e9) | 1, 0], unit = Math.min(h / 500, w / 560)
    const city = await plan(next, first, unit)
    if (mine !== turn) return
    if (at) for (const k in at) e.blood_free(at[k], sizes[k])
    W = w; H = h; n = size; sizes = next
    at = {}
    for (const k in sizes) at[k] = room(e, sizes[k])
    info = new Uint32Array(e.memory.buffer, at.info, 12)
    if (city) for (const k in city) new Uint8Array(e.memory.buffer, at[k], sizes[k]).set(new Uint8Array(city[k]))
    else {
      info.set(first)
      new Float32Array(e.memory.buffer, at.info, 12)[5] = unit
      e.city_build(at.info, at.sharp, n * 3, at.blur, n * 3, at.line, Math.max(W, H), at.mask, n, at.fog, n, at.goal, n, at.beads, BEADS)
    }
    info[3] = vision.getAttribute('aria-pressed') === 'true' ? 1 : 0
    canvas.width = W; canvas.height = H
    image = new ImageData(new Uint8ClampedArray(e.memory.buffer, at.px, n * 4), W, H)
    total = write(0, 0)
    if (calm || hand) { write(0, total); hand = total }
    if (calm) for (let i = 0; i < 90; i++) step(1 / 30)
    paint()
  }
  const vision = $('#vision')
  await build()
  vision.addEventListener('click', () => {
    info[3] = 1 - info[3]
    vision.setAttribute('aria-pressed', !!info[3])
    paint()
  })
  // Wipe the glass.
  let last = null
  const spot = (ev) => { const b = canvas.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width * W, (ev.clientY - b.top) / b.height * H] }
  const wipe = (a, b) => { e.city_wipe(at.info, at.fog, n, at.beads, BEADS, ...a, ...b, Math.min(H * 0.032, W * 0.04)); if (calm) paint() }
  canvas.addEventListener('pointerdown', (ev) => { if (ev.button) return; canvas.setPointerCapture(ev.pointerId); last = spot(ev); wipe(last, last) })
  canvas.addEventListener('pointermove', (ev) => { if (last) { const p = spot(ev); wipe(last, p); last = p } })
  for (const x of ['pointerup', 'pointercancel']) canvas.addEventListener(x, () => { last = null })
  let timer
  const shape = () => W / H
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => {
    const b = canvas.getBoundingClientRect()
    if (Math.abs(b.width / b.height / shape() - 1) > 0.03) build()
  }, 250) })
  if (calm) return
  watch(canvas, (on) => { live = on })
  watch(canvas, (on) => { near ||= on }, 0.4)
  const frame = (now) => {
    requestAnimationFrame(frame)
    const dt = (now - clock) / 1000
    if (dt < 0.030) return
    clock = now
    if (!live) return
    const t = Math.min(dt, 0.07)
    if (near && hand < total) { const to = hand + total * t / 2.2; write(hand, to); hand = to }
    step(t); paint()
  }
  requestAnimationFrame(frame)
})

// The speakers.
soon($('#speakers'), async () => {
  const e = await load('tekk'), canvas = $('#speakers'), ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, WAVE = 512
  const px = room(e, W * H * 4), wave = room(e, WAVE * 4), button = $('#tekk'), volume = $('#volume')
  const blocks = [...document.querySelectorAll('#map button')], starts = [...blocks, 0].map((_, i) => e.tekk_part(i)), BPM = e.tekk_tempo(), strip = e.tekk_strip()
  const heard = new Float32Array(WAVE), nodes = new Set(), CUT = 0.25, long = e.tekk_frames(44100) / 44100, hooks = [...document.querySelectorAll('[data-hook]')]
  let audio, gain, tune = hooks.findIndex((b) => b.getAttribute('aria-pressed') === 'true'), ear, rate, all, part, rig, air, l, r, feeder, on = false, frame0 = 0, sent = 0, zero = 0, live = false, beat = -1, drawn = 0, told = 0
  blocks.forEach((b, i) => { b.style.flexGrow = starts[i + 1] - starts[i] })
  const draw = (push) => {
    new Float32Array(e.memory.buffer, wave, WAVE).set(heard)
    e.tekk_draw(px, W * H, W, H, push, wave, WAVE)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(e.memory.buffer, px, W * H * 4), W, H), 0, 0)
  }
  draw(0)
  watch(canvas, (seen) => { live = seen })
  const loud = () => { gain?.gain.setTargetAtTime((volume.value / 100) ** 2 * 0.8, audio.currentTime, 0.02) }
  volume.addEventListener('input', loud)

  // Works out the next quarter second and lines it up behind the last one, always a few seconds ahead.
  function feed() {
    for (let n = document.hidden ? 99 : 4; n && zero + sent / rate < audio.currentTime + 3; n--) {
      const at = (frame0 + sent) % all, size = Math.min(part, all - at)
      e.tekk_render(rig, air, strip, l, size, r, size, at, rate, tune)
      const cut = audio.createBuffer(2, size, rate), node = audio.createBufferSource()
      cut.copyToChannel(new Float32Array(e.memory.buffer, l, size), 0)
      cut.copyToChannel(new Float32Array(e.memory.buffer, r, size), 1)
      node.buffer = cut
      node.connect(gain)
      node.start(zero + sent / rate)
      node.onended = () => nodes.delete(node)
      nodes.add(node)
      sent += size
    }
  }
  function halt(when = 0) {
    clearInterval(feeder)
    for (const n of nodes) n.stop(when)
    nodes.clear()
    on = false
  }
  const spot = () => Math.max(0, frame0 / rate + audio.currentTime - zero) % (all / rate)
  // With `go` it carries on where it is, without a gap.
  async function play(from, go) {
    if (!audio) {
      audio = new AudioContext({ sampleRate: 44100 }); rate = audio.sampleRate
      gain = audio.createGain(); gain.gain.value = 0
      ear = audio.createAnalyser(); ear.fftSize = 1024
      gain.connect(ear).connect(audio.destination)
      all = e.tekk_frames(rate); part = Math.floor(rate * CUT)
      rig = room(e, 256); air = room(e, strip * 4); l = room(e, part * 4); r = room(e, part * 4)
    }
    await audio.resume()
    const again = on
    const start = Math.ceil((audio.currentTime + (go ? 0.2 : 0.08)) * rate) / rate
    if (go) from = (spot() + start - audio.currentTime) * rate / all % 1
    if (on) halt(go ? start : 0)
    new Uint8Array(e.memory.buffer, rig, 256).fill(0)
    new Uint8Array(e.memory.buffer, air, strip * 4).fill(0)
    frame0 = Math.round(from * all); sent = 0
    zero = start
    on = true; button.textContent = 'Stop'
    loud(); feed(); feeder = setInterval(feed, 100)
    if (!again) requestAnimationFrame(frame)
  }
  button.addEventListener('click', () => { if (on) { halt(); button.textContent = 'Play tekk' } else play(0) })
  blocks.forEach((b, i) => b.addEventListener('click', () => play(starts[i])))
  hooks.forEach((b, i) => b.addEventListener('click', () => {
    tune = i
    for (const x of hooks) x.setAttribute('aria-pressed', x === b)
    play(0, on)
  }))
  const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  function tell(on, t, far) {
    blocks.forEach((b, i) => {
      const p = Math.max(0, Math.min(1, (far - starts[i]) / (starts[i + 1] - starts[i])))
      b.style.setProperty('--p', p * 100 + '%')
      if (on && p > 0 && p < 1) $('#part').textContent = b.title
    })
    if (!on) $('#part').textContent = '156 BPM, F minor'
    $('#clock').textContent = on ? `${time(t)} of ${time(long)}` : time(long)
  }
  function frame(now) {
    if (on && now - drawn < 15) return requestAnimationFrame(frame)
    drawn = now
    const t = on ? spot() : 0, far = on ? t * rate / all : 0
    const push = on ? e.tekk_push(t) : 0
    if (on) {
      ear.getFloatTimeDomainData(heard)
      const b = Math.floor(t * BPM / 60)
      if (b !== beat) { beat = b; const p = e.tekk_push((b + 0.06) * 60 / BPM); if (p > 0.1) globalThis.wall?.thump(p * (0.4 + volume.value / 100)) }
    } else heard.fill(0)
    if (!on || now - told > 120) { told = now; tell(on, t, far) }
    if (live && !calm) draw(push)
    if (on) requestAnimationFrame(frame)
  }
})

// The profile link needs an account, the name works everywhere, so there's both.
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', async () => {
  const note = $('small', b)
  try { await navigator.clipboard.writeText(b.dataset.copy); note.textContent = 'Copied. Say hola.' }
  catch { note.textContent = 'Select it and copy it'; getSelection().selectAllChildren($('b', b)) }
  await nap(2600)
  note.textContent = 'Copy the name'
})

// The bar at the top. On small screens the links wait behind a button.
const root = document.documentElement, menu = $('#menu')
const open = (yes) => { root.classList.toggle('open', yes); menu.setAttribute('aria-expanded', yes); menu.textContent = yes ? 'Close' : 'Menu' }
menu.addEventListener('click', () => open(!root.classList.contains('open')))
addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && root.classList.contains('open')) { open(false); menu.focus() } })
addEventListener('click', (ev) => { if (!ev.target.closest('header') || ev.target.closest('header a')) open(false) })
const bar = () => root.classList.toggle('moved', scrollY > 30)
addEventListener('scroll', bar, { passive: true })
bar()

// From now on links scroll smoothly. Until then the page jumps to where the address says.
const here = () => setTimeout(() => root.classList.add('here'), 300)
if (document.readyState === 'complete') here(); else addEventListener('load', here)

// On the front page it shows where you are.
if ($('.hero')) {
  const places = [...document.querySelectorAll('header nav a')].map((a) => [a, $('#' + (a.dataset.at || a.hash.slice(1)))])
  const spy = new IntersectionObserver((list) => {
    for (const x of list) {
      const a = places.find((p) => p[1] === x.target)[0]
      if (x.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current')
    }
  }, { rootMargin: '-45% 0px -55%' })
  for (const [, el] of places) spy.observe(el)
}

// How long ago GitHub was asked.
const ago = $('#ago')
if (ago) {
  const tell = () => {
    const m = Math.max(0, (Date.now() - new Date(ago.dateTime)) / 60000), say = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
    ago.textContent = m < 2 ? 'just now' : m < 60 ? say.format(-Math.round(m), 'minute') : m < 2880 ? say.format(-Math.round(m / 60), 'hour') : say.format(-Math.round(m / 1440), 'day')
  }
  tell()
  setInterval(tell, 60000)
}

// For people who look closely.
const title = document.title
document.addEventListener('visibilitychange', () => { document.title = document.hidden ? "you're ghosting me?" : title })
let typed = ''
addEventListener('keydown', (ev) => {
  if (ev.key.length !== 1 || ev.ctrlKey || ev.metaKey) return
  typed = (typed + ev.key.toLowerCase()).slice(-4)
  if (typed.endsWith('boo')) globalThis.wall?.flicker()
  if (typed.endsWith('0w0') && !calm) for (let i = 0; i < 26; i++) {
    const g = new Image()
    g.src = '/img/cursor.svg'; g.alt = ''; g.className = 'falling'
    g.style.cssText = `left:${Math.random() * 96}vw;animation-delay:${Math.random() * 1.6}s;--turn:${Math.random() * 720 - 360}deg`
    g.addEventListener('animationend', () => g.remove())
    document.body.append(g)
  }
})
console.log('%cYou opened the console. Of course you did.', 'font-size:18px;color:#e0303c')
console.log('Try typing 0w0 on the page. Or boo.')
