// Connects the city, the speakers and the game to the page. What they do is written in Blood, in src.
const $ = (q, el = document) => el.querySelector(q)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const nap = (ms) => new Promise((r) => setTimeout(r, ms))

async function load(name) {
  const r = await fetch(`/${name}.wasm`)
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
const soon = (el, start) => el && new IntersectionObserver((list, me) => {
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
  const blocks = [...document.querySelectorAll('#map button')], starts = [...blocks, 0].map((_, i) => e.tekk_part(i))
  const heard = new Float32Array(WAVE), nodes = new Set(), CUT = 0.25
  let audio, gain, ear, rate, all, part, rig, l, r, feeder, on = false, frame0 = 0, sent = 0, zero = 0, live = false, beat = -1, drawn = 0, told = 0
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
      e.tekk_render(rig, l, size, r, size, at, rate)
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
  function halt() {
    clearInterval(feeder)
    for (const n of nodes) n.stop()
    nodes.clear()
    on = false
  }
  async function play(from) {
    if (!audio) {
      audio = new AudioContext(); rate = audio.sampleRate
      gain = audio.createGain(); gain.gain.value = 0
      ear = audio.createAnalyser(); ear.fftSize = 1024
      gain.connect(ear).connect(audio.destination)
      all = e.tekk_frames(rate); part = Math.floor(rate * CUT)
      rig = room(e, 128); l = room(e, part * 4); r = room(e, part * 4)
    }
    await audio.resume()
    const again = on
    if (on) halt()
    new Uint8Array(e.memory.buffer, rig, 128).fill(0)
    frame0 = Math.round(from * all); sent = 0
    zero = Math.ceil((audio.currentTime + 0.08) * rate) / rate
    on = true; button.textContent = 'Stop'
    loud(); feed(); feeder = setInterval(feed, 100)
    if (!again) requestAnimationFrame(frame)
  }
  button.addEventListener('click', () => { if (on) { halt(); button.textContent = 'Play tekk' } else play(0) })
  blocks.forEach((b, i) => b.addEventListener('click', () => play(starts[i])))
  const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  function tell(on, t, far) {
    blocks.forEach((b, i) => {
      const p = Math.max(0, Math.min(1, (far - starts[i]) / (starts[i + 1] - starts[i])))
      b.style.setProperty('--p', p * 100 + '%')
      if (on && p > 0 && p < 1) $('#part').textContent = b.title
    })
    if (!on) $('#part').textContent = '172 BPM, F sharp minor'
    $('#clock').textContent = on ? `${time(t)} of 2:14` : '2:14'
  }
  function frame(now) {
    if (on && now - drawn < 15) return requestAnimationFrame(frame)
    drawn = now
    const t = on ? Math.max(0, frame0 / rate + audio.currentTime - zero) % (all / rate) : 0, far = on ? t * rate / all : 0
    const push = on ? e.tekk_push(t) : 0
    if (on) {
      ear.getFloatTimeDomainData(heard)
      const b = Math.floor(t * 172 / 60)
      if (b !== beat) { beat = b; const p = e.tekk_push((b + 0.06) * 60 / 172); if (p > 0.1) globalThis.wall?.thump(p * (0.4 + volume.value / 100)) }
    } else heard.fill(0)
    if (!on || now - told > 120) { told = now; tell(on, t, far) }
    if (live && !calm) draw(push)
    if (on) requestAnimationFrame(frame)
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
    g.src = '/img/cursor.svg'; g.alt = ''; g.className = 'falling'
    g.style.cssText = `left:${Math.random() * 96}vw;animation-delay:${Math.random() * 1.6}s;--turn:${Math.random() * 720 - 360}deg`
    g.addEventListener('animationend', () => g.remove())
    document.body.append(g)
  }
})
console.log('%cYou opened the console. Of course you did.', 'font-size:18px;color:#e0303c')
console.log('Try typing 0w0 on the page. Or boo.')
