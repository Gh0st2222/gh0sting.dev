// Left on read. This only shows things and passes taps on: every number comes from src/read.
import { $, calm, load, nap, room, soon, watch } from './rooms.js'

const all = (q, el = document) => [...el.querySelectorAll(q)]

soon($('.stage'), async () => {
  const e = await load('read'), L = 32, at = room(e, L * 8)
  // The memory moves when it grows, for example for a sound. So look again every time.
  let seen = new Float64Array(e.memory.buffer, at, L)
  const save = () => seen.buffer === e.memory.buffer ? seen : (seen = new Float64Array(e.memory.buffer, at, L))
  const NOW = 0, EVER = 1, TAPS = 2, HEAT = 4, BOOST = 5, GOAL = 6, GHOSTS = 7, OWN = 16, KNOW = 24
  const stage = $('.stage'), list = $('#g-in'), things = all('[data-thing]'), tricks = all('[data-trick]')
  const mails = [...$('#g-mail').content.children], goals = all('#g-goals li').map((x) => x.textContent)
  const ring = $('#g-call'), end = $('#g-end'), screen = $('.phone .screen')
  const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
  const num = (x) => x < 10 && x % 1 ? x.toFixed(1) : x < 10000 ? Math.floor(x).toLocaleString('en') : short.format(Math.floor(x))
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text }

  try {
    const old = JSON.parse(localStorage.left || 'null')
    if (old?.save?.length === L && old.save.every((x) => Number.isFinite(x) && x >= 0)) {
      save().set(old.save)
      const away = Math.min(8 * 3600, (Date.now() - old.at) / 1000)
      if (away > 60) { const got = e.read_tick(at, L, away); if (got >= 1) say(`While you were gone, your helpers ignored ${num(got)}.`, 9000) }
    }
  } catch {}
  let gone = false
  const keep = () => { const s = [...save()]; if (s.length === L && s.every(Number.isFinite)) try { localStorage.left = JSON.stringify({ save: s, at: Date.now() }) } catch {} }

  // Sounds, as loud as the slider says. It starts at zero, and remembers.
  const slider = $('#g-loud')
  let audio, gain
  const cuts = {}
  function play(kind, lift = 0) {
    if (!+slider.value) return
    if (!audio) { audio = new AudioContext(); gain = audio.createGain(); gain.connect(audio.destination); turn() }
    audio.resume()
    const key = kind + ':' + lift
    if (!cuts[key]) {
      const n = Math.floor(audio.sampleRate * [0.14, 0.4, 0.55, 0.9, 1.8][kind]), p = room(e, n * 4)
      e.read_sound(p, n, kind, audio.sampleRate, lift)
      cuts[key] = audio.createBuffer(1, n, audio.sampleRate)
      cuts[key].copyToChannel(new Float32Array(e.memory.buffer, p, n), 0)
      e.blood_free(p, n * 4)
    }
    const s = audio.createBufferSource()
    s.buffer = cuts[key]; s.connect(gain); s.start()
  }
  function turn() {
    const v = +slider.value
    gain?.gain.setTargetAtTime((v / 100) ** 2 * 1.3, audio.currentTime, 0.02)
    slider.setAttribute('aria-valuetext', v ? v + '%' : 'Off')
  }
  try { if (+localStorage.loud > 0) slider.value = localStorage.loud } catch {}
  turn()
  slider.addEventListener('input', turn)
  slider.addEventListener('change', () => { try { localStorage.loud = slider.value } catch {} play(1) })

  let quiet
  function say(text, ms = 4500) {
    const el = $('#g-news')
    el.textContent = text; el.classList.add('on')
    clearTimeout(quiet); quiet = setTimeout(() => el.classList.remove('on'), ms)
  }

  // The messages.
  const kinds = [0, 1, 2].map((k) => mails.filter((m) => +m.dataset.kind === k)), bags = [[], [], []]
  function arrive() {
    const x = Math.random(), k = x < 0.015 && save()[TAPS] > 25 ? 2 : x < 0.1 && save()[TAPS] > 8 ? 1 : 0
    if (!bags[k].length) bags[k] = [...kinds[k]].sort(() => Math.random() - 0.5)
    list.append(bags[k].pop().cloneNode(true))
  }
  for (let i = 0; i < 8; i++) arrive()
  function leave(li, by) {
    const i = [...list.children].indexOf(li)
    if (calm) { li.remove(); arrive(); return i }
    // It slides away over a copy of its place, so the next tap already hits the next message.
    const ghost = li.cloneNode(true), a = screen.getBoundingClientRect(), b = li.getBoundingClientRect(), z = a.width / screen.offsetWidth
    ghost.className = 'left ' + by
    ghost.inert = true
    ghost.style.cssText = `top:${(b.top - a.top) / z}px;width:${b.width / z}px;left:${(b.left - a.left) / z}px`
    ghost.addEventListener('animationend', () => ghost.remove())
    screen.append(ghost)
    li.remove(); arrive()
    return i
  }
  function pop(text, x, y, kind) {
    if (calm) return
    const a = screen.getBoundingClientRect(), el = document.createElement('b')
    el.className = 'pop k' + kind; el.textContent = text
    el.style.left = Math.max(30, Math.min(a.width - 60, x - a.left)) + 'px'; el.style.top = y - a.top + 'px'
    el.addEventListener('animationend', () => el.remove())
    screen.append(el)
  }
  list.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b || gone) return
    const li = b.parentElement, kind = +li.dataset.kind, focused = b === document.activeElement, r = b.getBoundingClientRect()
    const got = e.read_tap(at, L, kind)
    pop('+' + num(got), ev.clientX || r.right - 60, ev.clientY || r.top + 20, kind)
    const i = leave(li, 'mine')
    play(kind ? 1 : 0, Math.min(12, Math.floor(save()[3] / 4)))
    if (focused) $('button', list.children[Math.min(i, list.children.length - 1)])?.focus({ preventScroll: true })
    show()
  })

  // Buying.
  let many = 1
  const count = (i) => many || Math.max(1, e.read_most(at, L, i))
  things.forEach((b, i) => b.addEventListener('click', () => {
    if (!e.read_buy(at, L, i, count(i))) return
    const n = save()[OWN + i]
    if ([10, 25, 50, 100, 200].some((m) => n >= m && n - count(i) < m && many <= n)) say(`${$('b', b).textContent} works twice as hard from now on.`)
    play(1); show(); keep()
  }))
  tricks.forEach((b, i) => b.addEventListener('click', () => { if (e.read_learn(at, L, i)) { play(3); show(); keep() } }))
  for (const b of all('[data-many]')) b.addEventListener('click', () => {
    many = +b.dataset.many
    for (const x of all('[data-many]')) x.setAttribute('aria-pressed', x === b)
    show()
  })
  const tabs = all('.apps [role=tab]')
  function open(i, focus) {
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; $('#b-' + k).hidden = k !== i })
    $('.many').hidden = i !== 0
    if (focus) tabs[i].focus()
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => open(i))
    t.addEventListener('keydown', (ev) => { const d = { ArrowRight: 1, ArrowLeft: 2 }[ev.key]; if (d) { ev.preventDefault(); open((i + d) % 3, true) } })
  })
  open(0)
  for (const b of all('[data-to]')) b.addEventListener('click', () => {
    stage.dataset.show = b.dataset.to
    for (const x of all('[data-to]')) x.setAttribute('aria-pressed', x === b)
  })

  // Someone calls.
  let rings = 0, next = 35
  const WHO = ['Mum', 'Unknown number', 'Your boss', 'The dentist', 'Final boss', 'Your crush', 'Someone from 2014']
  function answer(rang) {
    rings = 0; ring.hidden = true
    next = 50 + Math.random() * 45
    const got = e.read_call(at, L, rang)
    say(rang ? `It gave up. +${num(got)}, and everything counts triple for ${Math.round(save()[BOOST])} seconds.` : `Declined. +${num(got)}.`)
    play(rang ? 3 : 0); show()
  }
  $('#g-no').addEventListener('click', () => { if (rings > 0) answer(0) })

  // The end, and after.
  $('#g-vanish').addEventListener('click', () => {
    const before = save()[EVER], more = e.read_vanish(at, L)
    if (!more) return
    gone = true
    $('#g-all').textContent = num(before)
    $('#g-more').textContent = more === 1 ? 'a ghost' : `${more} ghosts at once`
    end.hidden = false; ring.hidden = true; rings = 0
    stage.dataset.show = 'phone'
    for (const x of all('[data-to]')) x.setAttribute('aria-pressed', x.dataset.to === 'phone')
    list.inert = true
    play(4); show(); keep(); open(0)
    $('#g-again').focus({ preventScroll: true })
  })
  $('#g-again').addEventListener('click', () => { gone = false; end.hidden = true; list.inert = false; next = 40; $('button', list)?.focus({ preventScroll: true }) })

  function show() {
    const rate = e.read_rate(at, L), combo = e.read_combo(at, L)
    put($('#g-now'), num(save()[NOW]))
    put($('#g-rate'), rate ? `${num(rate)} a second` : '')
    $('#g-combo').style.setProperty('--w', save()[HEAT] / e.read_hold(at, L) * 100 + '%')
    put($('#g-combo span'), combo > 1 ? `Combo ×${combo}` : 'Combo')
    $('#g-combo').classList.toggle('on', combo > 1)
    stage.classList.toggle('boost', save()[BOOST] > 0)
    let can = 0
    things.forEach((b, i) => {
      const own = save()[OWN + i], n = count(i), price = e.read_price(at, L, i, n), hid = i > 0 && !own && save()[EVER] < e.read_price(at, L, i, 1) * 0.35
      b.disabled = hid || save()[NOW] < price || gone
      b.classList.toggle('hid', hid)
      can += !b.disabled
      put($('.own', b), own ? String(own) : '')
      put($('.price', b), hid ? '' : num(price) + (n > 1 ? ` for ${n}` : ''))
      b.title = own ? `${num(e.read_makes(at, L, i))} a second together` : ''
      if (hid !== (b.dataset.hid === '1')) {
        b.dataset.hid = hid ? '1' : ''
        const name = $('b', b), says = $('small', b)
        name.dataset.is ||= name.textContent; says.dataset.is ||= says.textContent
        name.textContent = hid ? '???' : name.dataset.is
        says.textContent = hid ? 'Ignore more people first.' : says.dataset.is
      }
    })
    tricks.forEach((b, i) => {
      const known = save()[KNOW + i] > 0
      b.disabled = known || save()[NOW] < e.read_fee(i) || gone
      b.classList.toggle('known', known)
      can += !b.disabled
      put($('.price', b), known ? 'Learned' : num(e.read_fee(i)))
    })
    put($('#g-can'), can ? String(can) : '')
    const more = e.read_ghosts(at, L), enough = save()[EVER] >= 1e6
    $('#g-vanish').disabled = !enough || gone
    put($('#g-ghosts'), `${save()[GHOSTS] ? `You are ${num(save()[GHOSTS])} ghosts. ` : ''}${enough ? `Vanish now to become ${num(more)} more.` : `Ignore ${num(1e6 - save()[EVER])} more to get there.`}`)
    const far = e.read_goal(at, L)
    put($('#g-goal'), far < 0 ? 'No goals left. You are free.' : `Goal: ${goals[save()[GOAL]]}`)
    $('.goal i').style.setProperty('--w', Math.max(0, far) * 100 + '%')
  }

  let live = false, last = performance.now(), saved = last, owed = 0
  watch(stage, (on) => { live = on }, 0.2)
  setInterval(() => {
    const now = performance.now(), dt = Math.min(3600, (now - last) / 1000)
    last = now
    if (gone) return
    e.read_tick(at, L, dt)
    if (e.read_goal(at, L) >= 1) { const done = goals[save()[GOAL]], got = e.read_claim(at, L); say(`Done: ${done}. +${num(got)}`); play(3) }
    // Your helpers take messages too.
    owed = live && !document.hidden ? Math.min(2, owed + dt * Math.min(2.5, e.read_rate(at, L) * 0.4)) : 0
    if (owed >= 1 && !rings) { owed--; const row = list.children[1 + Math.floor(Math.random() * 5)]; if (row && !row.contains(document.activeElement) && !row.matches(':hover') && row.dataset.kind !== '2') leave(row, 'theirs') }
    if (live && !document.hidden) {
      if (rings > 0) {
        rings -= dt
        $('.ring i').style.setProperty('--w', Math.max(0, rings / 7) * 100 + '%')
        if (rings <= 0) answer(1)
      } else if (save()[TAPS] >= 8 && (next -= dt) < 0) {
        rings = 7; ring.hidden = false
        $('#g-who').textContent = WHO[Math.floor(Math.random() * WHO.length)]
        $('.ring i').style.setProperty('--w', '100%')
        play(2); nap(1400).then(() => rings > 0 && play(2)); nap(3400).then(() => rings > 0 && play(2)); nap(5200).then(() => rings > 0 && play(2))
      }
    }
    if (now - saved > 5000) { saved = now; keep() }
    if (live) show()
  }, 100)
  const clock = () => { $('#g-clock').textContent = new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }
  clock(); setInterval(clock, 20000)
  addEventListener('pagehide', keep)
  // For the console, and for testing.
  globalThis.left = { ring: () => { next = 0; save()[TAPS] = Math.max(8, save()[TAPS]) }, give: (n) => { save()[NOW] += n; save()[EVER] += n } }
  show()
})
