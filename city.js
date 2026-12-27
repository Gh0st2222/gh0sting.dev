// Builds the city away from the page, so scrolling doesn't wait for it. Works out where every tower goes, then stops.
// If something goes wrong it says null, and rooms.js builds the city itself.
onmessage = (ev) => build(ev.data).catch(() => postMessage(null))

async function build({ sizes, info, unit }) {
  const { instance: { exports: e } } = await WebAssembly.instantiateStreaming(fetch('/city.wasm'), {})
  e.__wasm_call_ctors?.()
  const at = {}
  for (const k in sizes) if (!(at[k] = e.blood_alloc(sizes[k], 16) >>> 0)) throw Error('out of memory')
  const m = e.memory.buffer
  for (const k in sizes) new Uint8Array(m, at[k], sizes[k]).fill(0)
  new Uint32Array(m, at.info, 12).set(info)
  new Float32Array(m, at.info, 12)[5] = unit
  const n = sizes.mask
  e.city_build(at.info, at.sharp, n * 3, at.blur, n * 3, at.line, sizes.line / 4, at.mask, n, at.fog, n, at.goal, n, at.beads, sizes.beads / 24)
  const out = {}
  for (const k of ['info', 'sharp', 'blur', 'mask', 'fog', 'goal', 'beads']) out[k] = m.slice(at[k], at[k] + sizes[k])
  postMessage(out, Object.values(out))
}
