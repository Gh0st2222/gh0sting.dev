// Connects the city, the speakers and the game to the page. What they do is written in Blood, in src.
const $ = (q, el = document) => el.querySelector(q)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const nap = (ms) => new Promise((r) => setTimeout(r, ms))

async function load(name) {
  const r = await fetch(name + '.wasm')
  const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), {})
  instance.exports.__wasm_call_ctors?.()
  return instance.exports
}
const room = (e, bytes) => {
  const at = e.blood_alloc(bytes, 16) >>> 0
  if (!at) throw Error('out of memory')
  new Uint8Array(e.memory.buffer, at, bytes).fill(0)
  return at
}
// Runs `start` once, shortly before someone gets there. What can't start, leaves.
const soon = (el, start) => new IntersectionObserver((list, me) => {
  if (list.some((x) => x.isIntersecting)) { me.disconnect(); start().catch((x) => { console.error(x); el.closest('.window, .tekk, .read').hidden = true }) }
}, { rootMargin: '700px' }).observe(el)
const watch = (el, tell, threshold = 0) => new IntersectionObserver((l) => tell(l.at(-1).isIntersecting), { threshold }).observe(el)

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
  function build() {
    if (at) for (const k in at) e.blood_free(at[k], sizes[k])
    const b = canvas.getBoundingClientRect(), big = Math.min(1, Math.sqrt(470000 / (b.width * b.height * devicePixelRatio ** 2))) * devicePixelRatio
    W = Math.round(b.width * big); H = Math.round(b.height * big); n = W * H
    sizes = { info: 48, sharp: n * 12, blur: n * 12, line: Math.max(W, H) * 4, mask: n, fog: n * 4, goal: n * 4, beads: BEADS * 24, px: n * 4 }
    at = {}
    for (const k in sizes) at[k] = room(e, sizes[k])
    info = new Uint32Array(e.memory.buffer, at.info, 12)
    info.set([W, H, (Math.random() * 4e9) | 1, vision.getAttribute('aria-pressed') === 'true' ? 1 : 0])
    new Float32Array(e.memory.buffer, at.info, 12)[5] = Math.min(H / 500, W / 560)
    e.city_build(at.info, at.sharp, n * 3, at.blur, n * 3, at.line, Math.max(W, H), at.mask, n, at.fog, n, at.goal, n, at.beads, BEADS)
    canvas.width = W; canvas.height = H
    image = new ImageData(new Uint8ClampedArray(e.memory.buffer, at.px, n * 4), W, H)
    total = write(0, 0)
    if (calm || hand) { write(0, total); hand = total }
    if (calm) for (let i = 0; i < 90; i++) step(1 / 30)
    paint()
  }
  const vision = $('#vision')
  build()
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
  let timer, shape = W / H
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => {
    const b = canvas.getBoundingClientRect()
    if (Math.abs(b.width / b.height / shape - 1) > 0.03) { build(); shape = W / H }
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
  let audio, gain, ear, loop, source, drawn = 0, from = 0, live = false, beat = -1, rest = 1
  const heard = new Float32Array(WAVE)
  const draw = (push) => {
    new Float32Array(e.memory.buffer, wave, WAVE).set(heard)
    e.tekk_draw(px, W * H, W, H, push, wave, WAVE)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(e.memory.buffer, px, W * H * 4), W, H), 0, 0)
  }
  draw(0)
  watch(canvas, (on) => { live = on })
  const loud = () => { gain?.gain.setTargetAtTime((volume.value / 100) ** 2 * 0.9, audio.currentTime, 0.02) }
  volume.addEventListener('input', loud)

  // Works out the whole loop, a second at a time so the page keeps moving.
  async function mix() {
    const rate = audio.sampleRate, all = e.tekk_frames(rate), part = Math.floor(rate)
    const out = audio.createBuffer(2, all, rate), rig = room(e, 32), l = room(e, part * 4), r = room(e, part * 4)
    new Uint32Array(e.memory.buffer, rig, 8)[5] = 77
    for (let i = 0; i < all; i += part) {
      const n = Math.min(part, all - i)
      e.tekk_render(rig, l, n, r, n, i, rate)
      out.copyToChannel(new Float32Array(e.memory.buffer, l, n), 0, i)
      out.copyToChannel(new Float32Array(e.memory.buffer, r, n), 1, i)
      await nap(0)
    }
    e.blood_free(rig, 32); e.blood_free(l, part * 4); e.blood_free(r, part * 4)
    return out
  }
  button.addEventListener('click', async () => {
    if (source) { source.stop(); source = null; button.textContent = 'Play tekk'; return }
    if (button.disabled) return
    if (!audio) {
      button.disabled = true
      audio = new AudioContext()
      gain = audio.createGain(); gain.gain.value = 0
      ear = audio.createAnalyser(); ear.fftSize = 1024
      gain.connect(ear).connect(audio.destination)
      loop = await mix()
      button.disabled = false
    }
    await audio.resume()
    source = audio.createBufferSource()
    source.buffer = loop; source.loop = true
    source.connect(gain); loud()
    source.start(); from = audio.currentTime
    button.textContent = 'Stop'
    rest = 0
    requestAnimationFrame(frame)
  })
  function frame(now) {
    if (now - drawn < 15) return requestAnimationFrame(frame)
    drawn = now
    const t = source ? (audio.currentTime - from) % loop.duration : 0
    const push = source ? e.tekk_push(t) : 0
    if (source) {
      ear.getFloatTimeDomainData(heard)
      const b = Math.floor(t * 172 / 60)
      if (b !== beat) { beat = b; if (b % 32 < 30) globalThis.wall?.thump(0.35 + volume.value / 100) }
    } else { heard.fill(0); rest++ }
    if (live && !calm) draw(push)
    if (source || rest < 3) requestAnimationFrame(frame)
  }
})

// Left on read.
soon($('.phone'), async () => {
  const e = await load('read'), at = room(e, 72), save = new Float64Array(e.memory.buffer, at, 9)
  try { const old = JSON.parse(localStorage.read || '[]'); if (old.length === 9 && old.every((x) => Number.isFinite(x) && x >= 0)) save.set(old) } catch {}
  const list = $('#g-in'), shop = [...document.querySelectorAll('[data-thing]')], mails = [...$('#g-mail').content.children]
  const num = (x) => x < 1000 ? (x < 10 && x % 1 ? x.toFixed(1) : String(Math.floor(x))) : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.floor(x))
  let next = 0
  const order = mails.map((m, i) => i)
  const arrive = () => {
    if (next % order.length === 0) order.sort(() => Math.random() - 0.5)
    list.append(mails[order[next++ % order.length]].cloneNode(true))
  }
  const show = () => {
    $('#g-now').textContent = num(save[0])
    const rate = e.read_rate(at, 9)
    $('#g-rate').textContent = rate ? `${num(rate)} a second, and ${num(e.read_worth(at, 9))} for every click.` : 'One click at a time.'
    shop.forEach((b, i) => {
      const price = e.read_price(at, 9, i), own = save[3 + i]
      b.disabled = save[0] < price
      $('.price b', b).textContent = num(price)
      $('.price small', b).textContent = own ? `You have ${own}` : ''
    })
    const over = save[8] > 0
    if (over && $('#g-end').hidden) { $('#g-all').textContent = num(save[1]); $('#g-end').hidden = false; $('#g-again').focus({ preventScroll: true }) }
    if (!over) $('#g-end').hidden = true
    list.inert = $('#g-shop').inert = over
  }
  const keep = () => { try { localStorage.read = JSON.stringify([...save]) } catch {} }
  for (let i = 0; i < 6; i++) arrive()
  list.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    const i = [...list.children].indexOf(b.parentElement), focused = b === document.activeElement
    e.read_click(at, 9)
    b.parentElement.remove(); arrive(); show()
    if (focused) $('button', list.children[Math.min(i, list.children.length - 1)]).focus({ preventScroll: true })
  })
  shop.forEach((b, i) => b.addEventListener('click', () => { if (e.read_buy(at, 9, i)) { show(); keep() } }))
  $('#g-again').addEventListener('click', () => { save.fill(0); keep(); show() })
  let last = performance.now()
  setInterval(() => {
    const now = performance.now()
    if (!(save[8] > 0)) e.read_tick(at, 9, Math.min(60, (now - last) / 1000))
    last = now; show()
  }, 100)
  setInterval(keep, 5000)
  addEventListener('pagehide', keep)
  show()
})

// Discord has no links to a name, so this copies it.
$('#discord').addEventListener('click', async () => {
  const b = $('#discord'), note = $('small', b)
  try { await navigator.clipboard.writeText(b.dataset.name); note.textContent = 'Copied. Say hola.' }
  catch { note.textContent = 'Select it and copy it'; getSelection().selectAllChildren($('span', b)) }
  await nap(2600)
  note.textContent = 'Copy my Discord name'
})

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
    g.src = 'img/cursor.svg'; g.alt = ''; g.className = 'falling'
    g.style.cssText = `left:${Math.random() * 96}vw;animation-delay:${Math.random() * 1.6}s;--turn:${Math.random() * 720 - 360}deg`
    g.addEventListener('animationend', () => g.remove())
    document.body.append(g)
  }
})
console.log('%cYou opened the console. Of course you did.', 'font-size:18px;color:#e0303c')
console.log('Try typing 0w0 on the page. Or boo.')
