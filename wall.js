// Gives the Blood module memory, tells it where things are on the page, and copies its pixels out.
// Everything about how blood looks and moves is in src/wall.
const $ = (q, el = document) => el.querySelector(q)
const $$ = (q, el = document) => [...el.querySelectorAll(q)]
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const DROPS = 420, DROP = 40, TMP = 5400, MOST = 90
const canvas = $('#wall canvas')
const ctx = canvas.getContext('2d')
let e, at, W, H, TW, TH, rows, q, world, worldF, image, solids = 0, cam = -1, columns
let lines = [], hand = 0, ready = false, all = true

const load = async () => {
  const r = await fetch('/wall.wasm')
  const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), {})
  instance.exports.__wasm_call_ctors?.()
  return instance.exports
}

const box = (el) => {
  const r = el.getBoundingClientRect()
  return { x: r.left * q, y: (r.top + scrollY) * q, w: r.width * q, h: r.height * q }
}
const skin = () => [at.film, W * H, at.stain, W * H, at.tiles, TW * TH, at.drops, DROPS]
const text = (t) => {
  const b = new TextEncoder().encode(t)
  new Uint8Array(e.memory.buffer, at.word, b.length).set(b)
  return b.length
}

// Sizes the wall to the page. Phones get fewer pixels.
const most = matchMedia('(pointer: coarse)').matches || navigator.deviceMemory < 4 ? 11e6 : 44e6
function build() {
  const fresh = !at
  if (at) for (const k in at) e.blood_free(at[k], sizes[k])
  const wide = root.clientWidth, high = document.body.offsetHeight
  q = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(most / (wide * high)))
  TW = Math.ceil(wide * q / 64); W = TW * 64
  H = Math.floor(high * q); TH = Math.ceil(H / 64)
  rows = Math.min(Math.ceil(innerHeight * q / 64) + 5, TH)
  columns = W / 4
  sizes = {
    world: 64, film: W * H * 4, stain: W * H, tiles: TW * TH, drops: DROPS * DROP, pool: columns * 8,
    solids: MOST * 20, tmp: TMP * 4, px: W * rows * 64 * 4, list: TW * rows * 4, word: 64,
  }
  at = {}
  for (const k in sizes) {
    at[k] = e.blood_alloc(sizes[k], 16) >>> 0
    if (!at[k]) throw Error('out of memory')
  }
  const m = e.memory.buffer
  // New memory is empty already. Left alone, it only takes up room where there's blood.
  for (const k in sizes) if (!fresh || sizes[k] < 1e6) new Uint8Array(m, at[k], sizes[k]).fill(0)
  world = new Uint32Array(m, at.world, 16)
  worldF = new Float32Array(m, at.world, 16)
  world.set([W, H, TW, TH, (Math.random() * 4e9) | 1])
  worldF[8] = q
  worldF[10] = box($('footer')).y + 84 * q
  world[7] = root.dataset.lights === 'off' ? 1 : 0
  worldF[13] = 1e6
  canvas.width = W; canvas.height = rows * 64
  canvas.style.width = W / q + 'px'; canvas.style.height = rows * 64 / q + 'px'
  image = new ImageData(new Uint8ClampedArray(m, at.px, W * rows * 64 * 4), W, rows * 64)
  cam = -1; all = true
  measure()
}
let sizes

function measure() {
  const list = $$('[data-solid], [data-soft]').filter((el) => el.offsetParent && el.offsetWidth).map((el) => {
    const b = box(el), soft = el.hasAttribute('data-soft') ? 1 : 0, pad = soft ? 10 * q : 0
    return [b.x - pad, b.y - pad, b.x + b.w + pad, b.y + b.h + pad, soft]
  })
  solids = Math.min(list.length, MOST)
  new Float32Array(e.memory.buffer, at.solids, solids * 5).set(list.slice(0, MOST).flat())
}

// The name, on one line or two, and a few words that only luminol can find.
function plan() {
  lines = []
  if (!$('#name')) return
  const b = box($('#name')), narrow = b.h > b.w * 0.6
  const words = narrow ? ['gh0st', 'ing'] : ['gh0sting']
  const unit = b.w / e.wall_measure(at.word, text(words[0]))
  lines = words.map((word, i) => {
    const n = text(word), y = b.y + unit * (0.86 + i * 2.36)
    const x = b.x + unit * (0.1 + i * 0.9)
    return { word, x, y, unit, len: e.wall_write(world.byteOffset, ...skin(), at.word, n, x, y, unit, 0, 0, 1) }
  })
}
function whisper(word, x, y, unit) {
  e.wall_write(world.byteOffset, ...skin(), at.word, text(word), x, y, unit, 0, 1e3, 0)
}
function secrets() {
  if (!$('#name')) return
  const g = box($('.ghost .head')), w = box($('.how'))
  const u = Math.min(46 * q, W * 0.045)
  whisper('still here', Math.max(g.x, W * 0.05), g.y + g.h + 58 * q, u * 0.62)
  whisper('huh?', W * 0.68, w.y + 70 * q, u)
}
function write(from, to) {
  let done = 0
  for (const l of lines) {
    if (to > done && from < done + l.len) {
      e.wall_write(world.byteOffset, ...skin(), at.word, text(l.word), l.x, l.y, l.unit, from - done, to - done, 1)
    }
    done += l.len
  }
  return done
}

// Every now and then another drip starts somewhere in the name.
let nextDrip = 0, spent = 0
function leak(t) {
  if (!lines.length || t < nextDrip || spent > 20 || world[5] > 40) return
  nextDrip = t + 1.2 + spent * 0.35
  const film = new Float32Array(e.memory.buffer, at.film, W * H)
  for (let k = 0; k < 30; k++) {
    const l = lines[(Math.random() * lines.length) | 0]
    const x = l.x + Math.random() * l.unit * 7.6, y = l.y + (0.2 + Math.random() * 0.8) * l.unit
    if (x < W && film[(y | 0) * W + (x | 0)] > 2 * q) {
      e.wall_drip(world.byteOffset, at.drops, DROPS, x, y, 4.5 + Math.random() * 4)
      spent++
      return
    }
  }
}

let painted = 0, heavy = 0
function paint(t) {
  const max = TH - rows
  const want = Math.max(0, Math.min(max, Math.floor(scrollY * q / 64) - 2))
  // Blood is slow, so more than 100 pictures a second are wasted, unless someone is writing.
  // On a slow computer it takes at most half of the time, and the page stays smooth.
  if (want === cam && !all && t - painted < (heavy > 24 ? heavy * 2 : pointer.down ? 0 : 9.5)) return
  painted = t
  let f0 = 0, f1 = 0, moved = false
  if (want !== cam || all) {
    const by = want - cam, row = W * 64 * 4
    if (cam < 0 || all || Math.abs(by) >= rows) { f1 = rows }
    else {
      const px = new Uint8Array(e.memory.buffer, at.px, rows * row)
      if (by > 0) { px.copyWithin(0, by * row); f0 = rows - by; f1 = rows }
      else { px.copyWithin(-by * row, 0, (rows + by) * row); f1 = -by }
    }
    cam = want; moved = true; all = false
    canvas.style.transform = `translateY(${cam * 64 / q}px)`
  }
  const n = e.wall_paint(world.byteOffset, at.film, W * H, at.stain, W * H, at.tiles, TW * TH, at.drops, DROPS,
    at.pool, columns * 2, at.tmp, TMP, at.px, W * rows * 64, at.list, TW * rows, cam, rows, f0, f1)
  if (moved || n > TW * rows * 0.6) { ctx.putImageData(image, 0, 0); return }
  const list = new Uint32Array(e.memory.buffer, at.list, n)
  for (let i = 0; i < n;) {
    let j = i + 1
    while (j < n && list[j] === list[j - 1] + 1 && list[j] % TW) j++
    const x = (list[i] % TW) * 64, y = Math.floor(list[i] / TW) * 64
    ctx.putImageData(image, 0, 0, x, y, (j - i) * 64, 64)
    i = j
  }
}

const step = (dt) => e.wall_step(world.byteOffset, ...skin(), at.solids, solids, at.pool, columns * 2, dt)

let last = 0, clock = 0, cost = 0, shown = 0, wiping = null, total = 0, busy = 0
function frame(now) {
  requestAnimationFrame(frame)
  if (!ready) return
  const dt = Math.min((now - last) / 1000, 1 / 24)
  last = now; clock += dt
  const begun = performance.now()
  if (hand < total) {
    const to = hand + total * dt / 2.7
    write(hand, to); hand = to
  } else leak(clock)
  if (wiping) {
    const to = Math.min(wiping.y + (wiping.end - wiping.y0) * dt / 0.7, wiping.end)
    e.wall_wipe(world.byteOffset, ...skin(), Math.max(wiping.y0, wiping.y - 40 * q), to)
    wiping.y = to
    if (to >= wiping.end) { wiping = null; if (scrollY < innerHeight) setTimeout(() => { hand = 0; spent = 0 }, 1300); else { hand = 0; spent = 0 } }
  }
  if (world[7] && worldF[13] < W + H) { worldF[13] += dt * (Math.max(W, innerHeight * q) * 0.95 + worldF[13] * 0.9) }
  if (pointer.down && pointer.moved) drag()
  step(dt)
  paint(now)
  cost += (performance.now() - begun - cost) * 0.05
  if (painted === now) { const more = performance.now() - begun - heavy; heavy += more * (more > 0 ? 0.25 : 0.05) }
  if (now - shown > 400 && $('#s-time')) {
    shown = now
    $('#s-drops').textContent = world[5]
    $('#s-time').textContent = cost.toFixed(1) + ' ms'
  }
}

// Clicking splatters, dragging writes. Links, buttons, windows and text keep working as usual.
const pointer = { down: false, moved: false, x: 0, y: 0, px: 0, py: 0 }
const spot = (ev) => ({ x: ev.pageX * q, y: ev.pageY * q })
const onWall = (el) => !el.closest('a, button, [data-solid], pre, header')
function drag() {
  const { x, y, px, py } = pointer
  if (Math.hypot(x - px, y - py) < 1.5) return
  e.wall_smear(world.byteOffset, ...skin(), px, py, x, y, 8.5 * q)
  pointer.px = x; pointer.py = y
}
function splat(x, y, power = 1) {
  if (y > worldF[10]) e.wall_stir(at.pool, columns * 2, x, 320 * q * power, 120 * q)
  else e.wall_splat(world.byteOffset, ...skin(), x, y, power)
  if (calm) settle(200)
}
addEventListener('pointerdown', (ev) => {
  if (!ready || ev.button || !onWall(ev.target)) return
  const p = spot(ev)
  Object.assign(pointer, { down: ev.pointerType === 'mouse' || ev.pointerType === 'pen', moved: false, x: p.x, y: p.y, px: p.x, py: p.y, sx: p.x, sy: p.y, tap: true })
  if (pointer.down && !ev.target.closest('p, h2, h3, li, dl, figcaption')) root.classList.add('writing')
  else pointer.down = false
})
addEventListener('pointermove', (ev) => {
  if (!ready) return
  const p = spot(ev)
  if (Math.abs(p.y - worldF[10]) < 60 * q) e.wall_stir(at.pool, columns * 2, p.x, Math.max(-60, Math.min(60, ev.movementY * 9)) * q, 50 * q)
  pointer.x = p.x; pointer.y = p.y
  if (Math.hypot(p.x - pointer.sx, p.y - pointer.sy) > 7 * q) { pointer.tap = false; if (pointer.down) pointer.moved = true }
})
addEventListener('pointerup', (ev) => {
  if (ready && pointer.tap && onWall(ev.target) && !String(getSelection())) splat(pointer.sx, pointer.sy)
  if (calm && pointer.moved) { drag(); settle(60) }
  pointer.down = pointer.tap = false
  root.classList.remove('writing')
})
addEventListener('pointercancel', () => { pointer.down = pointer.tap = false; root.classList.remove('writing') })

// Runs time forward without showing it, for people who asked for less motion.
function settle(steps) {
  for (let i = 0; i < steps; i++) step(1 / 60)
  all = true; paint(0)
}

// For the console: wall.skip(20) jumps 20 seconds ahead.
globalThis.wall = {
  skip(seconds) {
    if (hand < total) { write(hand, total); hand = total }
    for (let i = 0; i < seconds * 60; i++) { clock += 1 / 60; leak(clock); step(1 / 60) }
    all = true
  },
  flicker,
  // The bass reaches the pool.
  thump(hard) {
    if (!ready || calm) return
    for (const x of [0.12, 0.38, 0.62, 0.88]) e.wall_stir(at.pool, columns * 2, x * W, -150 * hard * q, 110 * q)
  },
}

$('#clean').addEventListener('click', () => {
  if (!ready || wiping) return
  if (calm) { e.wall_wipe(world.byteOffset, ...skin(), 0, H); write(0, total); settle(500); return }
  hand = total
  const y = Math.max(0, scrollY * q - 40)
  wiping = { y, y0: y, end: Math.min(H, (scrollY + innerHeight) * q + 40) }
})

// Three kinds of light. In the dark, luminol shows every stain there has ever been.
const lamps = $$('[data-lamp]')
const PAPER = { on: '#e8ecea', dim: '#0e0e11', off: '#07090d' }
function shine(mode, from) {
  root.dataset.lights = mode
  if (!ready) return
  const b = box(from || $('.bulb'))
  world[7] = mode === 'off' ? 1 : 0
  worldF[11] = b.x + b.w / 2; worldF[12] = b.y + b.h / 2
  worldF[13] = from && !calm ? 0 : 1e6
  all = true
  if (calm) paint(0)
}
function lamp(mode, from) {
  if (!PAPER[mode]) mode = 'dim'
  for (const b of lamps) b.setAttribute('aria-pressed', b.dataset.lamp === mode)
  try { localStorage.room = mode } catch {}
  $('meta[name=theme-color]').content = PAPER[mode]
  shine(mode, from)
}
for (const b of lamps) b.addEventListener('click', () => lamp(b.dataset.lamp, b))
lamp(root.dataset.lights)

// The lamp has a bad contact. Now and then it goes out, and for a moment you see what it hides.
const nap = (ms) => new Promise((r) => setTimeout(r, ms))
let dying = false
async function flicker() {
  if (dying || calm || !ready || pointer.down || root.dataset.lights !== 'dim' || scrollY > innerHeight * 0.7) return
  dying = true
  root.classList.add('blink')
  shine('off'); await nap(620)
  if (root.dataset.lights === 'off' && world[7]) { shine('dim'); await nap(170); shine('off'); await nap(260) }
  shine(lamps.find((b) => b.getAttribute('aria-pressed') === 'true').dataset.lamp)
  root.classList.remove('blink')
  dying = false
}
async function contact() {
  await nap(14000)
  for (;;) { if (!document.hidden) await flicker(); await nap(40000 + Math.random() * 60000) }
}
if (!calm) contact()

// Pictures.
function pick(set, i, focus) {
  $$('[role=tab]', set).forEach((t, k) => {
    t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1
    if (k === i && focus) t.focus()
  })
  $$('figure', set).forEach((f, k) => { f.hidden = k !== i })
  if (ready) measure()
}
for (const set of $$('.show')) {
  const tabs = $$('[role=tab]', set)
  tabs.forEach((t, i) => {
    t.tabIndex = i ? -1 : 0
    t.addEventListener('click', () => { set.dataset.taken = 1; pick(set, i) })
    t.addEventListener('keydown', (ev) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[ev.key]
      if (to === undefined) return
      ev.preventDefault(); set.dataset.taken = 1
      pick(set, (to + tabs.length) % tabs.length, true)
    })
  })
}

// Ghost's own cursor clicks through its pictures until you take over.
const show = $('.show[data-set=ghost]'), ghost = $('.cursor')
if (show) {
let turn = 0, rounds = 0, seen = false, over = false
const move = (el, dx, dy) => {
  const a = show.getBoundingClientRect(), b = el.getBoundingClientRect()
  ghost.style.transform = `translate(${b.left - a.left + b.width * dx}px, ${b.top - a.top + b.height * dy}px)`
}
show.addEventListener('pointerenter', () => { over = true })
show.addEventListener('pointerleave', () => { over = false })
async function haunt() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  if (show.dataset.taken || rounds > 4) { ghost.classList.remove('on'); return }
  if (seen && !over && !document.hidden) {
    if (++rounds > 4) { ghost.classList.remove('on'); return }
    turn = (turn + 1) % 4
    const tab = $$('[role=tab]', show)[turn]
    ghost.classList.add('on')
    move(tab, 0.55, 0.45)
    await wait(1250)
    if (!show.dataset.taken && !over) {
      ghost.classList.add('press'); pick(show, turn); await wait(160); ghost.classList.remove('press')
      await wait(700)
      move($('figure:not([hidden]) img', show), [0.5, 0.86, 0.62, 0.3][turn], [0.5, 0.42, 0.4, 0.55][turn])
    }
  }
  setTimeout(haunt, 3600)
}
new IntersectionObserver(([x]) => { seen = x.isIntersecting }, { threshold: 0.35 }).observe(show)
if (!calm) { move(show, 0.7, 0.3); setTimeout(haunt, 1200)
  addEventListener('resize', () => move(show, 0.6, 0.3)) }
}

// Is there text within r of this spot?
function words(x, y, r) {
  const s = new Float32Array(e.memory.buffer, at.solids, solids * 5)
  for (let i = 0; i < s.length; i += 5) if (s[i + 4] && x > s[i] - r && y > s[i + 1] - r && x < s[i + 2] + r && y < s[i + 3] + r) return true
  return false
}

// The first time you see a window, something hits the wall above it, and it bleeds from below.
const bleed = new IntersectionObserver((list) => {
  for (const x of list) if (x.isIntersecting && ready) {
    bleed.unobserve(x.target)
    const b = box(x.target)
    if (x.target.matches('.show img, .code, .pulls, .tablet, .desk, .track, .big img')) {
      const free = x.target.matches('.show[data-set=ghost] img') ? 0.2 : 0.55
      for (let k = 0; k < 24; k++) {
        const sx = b.x + b.w * (free + Math.random() * 0.3), sy = b.y - (62 - k) * q
        if (words(sx, sy, 26 * q)) continue
        e.wall_splat(world.byteOffset, ...skin(), sx, sy, 0.95)
        break
      }
    }
    for (const p of [0.07, 0.2, 0.83, 0.94]) {
      if (Math.random() < 0.8) e.wall_drip(world.byteOffset, at.drops, DROPS, b.x + b.w * (p + Math.random() * 0.05), b.y + b.h + 2 * q, 4.5 + Math.random() * 4)
    }
  }
}, { threshold: 0.25 })

// The newest version of each app, straight from GitHub.
for (const a of $$('[data-repo]')) {
  fetch(`https://api.github.com/repos/${a.dataset.repo}/releases/latest`).then((r) => r.ok ? r.json() : Promise.reject()).then((r) => {
    const file = r.assets.find((f) => f.name.endsWith('-setup.exe'))
    if (!file) return
    a.href = file.browser_download_url
    const note = $('.release', a.parentElement)
    if (note) note.textContent = `Version ${r.tag_name.replace(/^v/, '')}, ${Math.round(file.size / 1e6)} MB`
  }).catch(() => {})
}

function start(again) {
  build(); plan(); secrets()
  total = lines.reduce((n, l) => n + l.len, 0)
  if (again || calm) { write(0, total); hand = total }
  ready = true
  if (calm) { for (let i = 0; i < 14; i++) { nextDrip = 0; leak(1) } settle(900) }
}
let width = 0
try {
  e = await load()
  await document.fonts.ready
  width = root.clientWidth
  start(false)
  for (const el of $$('[data-solid]')) bleed.observe(el)
  if (calm) addEventListener('scroll', () => requestAnimationFrame(() => paint(0)), { passive: true })
  else requestAnimationFrame(frame)
  let timer
  addEventListener('resize', () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (root.clientWidth !== width || Math.abs(document.body.offsetHeight * q - H) > 64) { width = root.clientWidth; start(true) }
      else if (Math.min(Math.ceil(innerHeight * q / 64) + 5, TH) > rows) start(true)
    }, 200)
  })
} catch (err) {
  console.error(err)
  root.classList.add('no-wall')
  $('#wall').remove()
}
