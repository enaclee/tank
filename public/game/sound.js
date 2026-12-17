// KAGE's score, instruments and foley share a single, gesture-unlocked audio graph.
// No sample downloads. Schedule against the audio clock, independent of render FPS.
let audio, master, score, sfx, noise, timer, wind, breeze, beat = 0, next = 0
let enabled = true, music = true, mode = 'menu', arena = 0, touched = false
const strings = new Map()
const voices = new Map()
const random = (lo, hi) => lo + Math.random() * (hi - lo)
const audible = () => enabled && !globalThis.document?.hidden && audio && audio.state !== 'closed'
const performing = () => audible() && music && mode !== 'pause'

function gain(value, destination) {
  const node = audio.createGain()
  node.gain.value = value
  node.connect(destination)
  return node
}
function pan(x, destination) {
  if (!audio.createStereoPanner || !x) return destination
  const p = audio.createStereoPanner()
  p.pan.value = x
  p.connect(destination)
  return p
}
function filter(type, hz, q, destination) {
  const f = audio.createBiquadFilter()
  f.type = type
  f.frequency.value = hz
  f.Q.value = q
  f.connect(destination)
  return f
}
function room(bus, amount) {
  // Two diffuse early reflections, no continuously running feedback loop.
  for (const [seconds, side, level] of [[.072, -.68, .68], [.165, .62, .39]]) {
    const delay = audio.createDelay(.2)
    delay.delayTime.value = seconds
    bus.connect(delay)
    delay.connect(filter('lowpass', 2400, .45, gain(level * amount, pan(side, master))))
  }
}
function init() {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!Context) return
  audio = new Context({ latencyHint: 'interactive' })
  const limit = audio.createDynamicsCompressor()
  limit.threshold.value = -10
  limit.ratio.value = 6
  limit.knee.value = 8
  limit.attack.value = .003
  limit.release.value = .17
  limit.connect(audio.destination)
  master = gain(.79, limit)
  score = gain(0, master)
  sfx = gain(.88, master)
  room(score, .46)
  room(sfx, .18)
  noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = random(-1, 1)
  audio.onstatechange = () => {
    if (audio.state === 'running') sync()
  }
  globalThis.document?.addEventListener('visibilitychange', sync)
  globalThis.addEventListener?.('pageshow', sync)
}
function release(src) {
  if (!voices.delete(src)) return
  src.onended = null
  src.disconnect()
}
function clearVoices(bus) {
  for (const [source, group] of voices) {
    if (!bus || group === bus) {
      source.stop()
      release(source)
    }
  }
}
function sync() {
  if (!audio || audio.state === 'closed') return
  if (!audible()) {
    stopScore()
    clearVoices()
    if (audio.state === 'running') audio.suspend().catch(() => {})
    return
  }
  if (audio.state !== 'running') audio.resume().catch(() => {})
  if (!performing()) stopScore()
  else if (!timer) {
    const at = audio.currentTime
    score.gain.setTargetAtTime(mode === 'menu' ? .61 : .49, at, .11)
    wind = audio.createBufferSource()
    wind.buffer = noise
    wind.loop = true
    wind.playbackRate.value = .76
    breeze = filter('bandpass', [365, 240, 590][arena] || 365, .84, gain(.086, score))
    wind.connect(breeze)
    wind.start(at)
    beat = 0
    next = at + .07
    timer = setInterval(sequence, 90)
    sequence()
  }
}
function stopScore() {
  if (!timer) return
  clearInterval(timer)
  timer = null
  score.gain.setTargetAtTime(0, audio.currentTime, .03)
  wind.stop()
  wind.disconnect()
  wind = breeze = null
  clearVoices(score)
}
export function unlock() {
  touched = true
  if (!enabled) return
  try {
    if (!audio) init()
    if (audio && (audio.state !== 'running' || (performing() && !timer))) sync()
  } catch {
    // System restrictions or a missing output device must never block a match.
    enabled = false
  }
}
export function configure(on, withMusic) {
  enabled = !!on
  music = !!withMusic
  if (!audio && touched && enabled) unlock()
  else sync()
}
export function scene(name, index = 0) {
  if (mode === name && arena === index) return
  stopScore()
  mode = name
  arena = index
  sync()
}

// Each voice has its own short attack and natural release, then removes itself.
function play(source, bus, at, level, length, side, attack, fx) {
  if (voices.size >= 48) return
  const env = gain(0, pan(side, bus))
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(level, at + attack)
  env.gain.exponentialRampToValueAtTime(.00005, at + length)
  source.connect(fx ? fx(env) : env)
  voices.set(source, bus)
  source.onended = () => release(source)
  source.start(at)
  source.stop(at + length + .01)
}
function tone(t, from, to, level, seconds, side = 0, bus = sfx, attack = .003) {
  const osc = audio.createOscillator()
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + Math.min(.13, seconds * .7))
  play(osc, bus, t, level, seconds, side, attack)
}
function rush(t, from, to, level, seconds, side = 0, attack = .004, bus = sfx) {
  const src = audio.createBufferSource()
  src.buffer = noise
  src.playbackRate.value = random(.86, 1.15)
  play(src, bus, t, level, seconds, side, attack, out => {
    const f = filter('bandpass', from, 1, out)
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + seconds * .66)
    return f
  })
}

// A plucked, damped string. Fractional delay compensates for the low-pass phase
// shift; cache only the fixed notes of the three pentatonic arrangements.
function pluck(t, hz, side, level, bus = score) {
  if (!strings.has(hz)) {
    const rate = audio.sampleRate
    const sample = audio.createBuffer(1, Math.floor(rate * 1.9), rate)
    const y = sample.getChannelData(0)
    const delay = rate / hz - .5
    const n = Math.floor(delay), blend = delay - n
    for (let i = 0; i < n + 2; i++) y[i] = random(-1, 1)
    let peak = 0
    for (let i = n + 2; i < y.length; i++) {
      const j = i - n
      y[i] = .497 * ((1 - blend) * y[j] + y[j - 1] + blend * y[j - 2])
      if (i < n * 4) continue
      peak = Math.max(peak, Math.abs(y[i]))
    }
    const scale = .43 / Math.max(peak, .18)
    for (let i = 0; i < y.length; i++) y[i] *= scale
    strings.set(hz, sample)
  }
  const src = audio.createBufferSource()
  src.buffer = strings.get(hz)
  play(src, bus, t, level, 1.88, side, .005, out => filter('highpass', hz * .76, .9, out))
  tone(t, hz * 1.013, hz, level * .41, 1.63, side, bus, .008)
}
function drum(t, hz, level, side = 0, bus = score) {
  tone(t, hz * 2.45, hz, level, .72, side, bus)
  tone(t, hz * 2.92, hz * 2.17, level * .38, .32, side, bus)
  rush(t, 1800, 330, level * .61, .14, side, .002, bus)
}
function gong(t, hz, level) {
  for (const [ratio, v, length] of [[1, 1, 3.8], [1.018, .41, 3.1], [1.52, .45, 2.7], [2.67, .27, 2.5], [4.1, .2, 1.5], [6.8, .13, 1.1]]) {
    tone(t, hz * ratio * .957, hz * ratio, level * v, length, random(-.22, .22), sfx, .042)
  }
  rush(t, 1600, 380, level * .8, .78)
}

// Two interlocking phrases. The breathing spaces between notes leave room for
// impact cues; no looped backing track competes with the fight.
const pitches = [146.83, 164.81, 174.61, 220, 233.08, 293.66, 329.63, 349.23, 440, 466.16, 587.33]
const melody = [
  {0: 3, 5: 4, 6: 5, 11: 2, 16: 0, 22: 1, 24: 3, 28: 2},
  {0: 5, 3: 7, 4: 6, 9: 3, 12: 4, 20: 2, 23: 1, 24: 0},
  {0: 2, 4: 3, 7: 5, 8: 8, 14: 7, 16: 6, 18: 5, 25: 3},
]
function sequence() {
  if (!performing() || audio.state !== 'running') return
  const now = audio.currentTime
  if (next < now) next = now + .02
  while (next < now + .18) {
    const bar = beat % 16, pos = beat % 32, battle = mode === 'battle'
    const note = melody[(arena + Math.floor(beat / 32)) % 3][pos]
    if (note != null) pluck(next, pitches[note], random(-.5, .5), battle ? .117 : .175)
    if (bar % 4 === 0) {
      const centre = [365, 240, 590][arena] || 365
      breeze.frequency.setTargetAtTime(centre * random(.65, 1.65), next, .72)
      wind.playbackRate.setTargetAtTime(random(.65, .96), next, .8)
    }
    if (bar === 0) {
      tone(next, 73.41, 73.41, .105, 4.65, -.18, score, .5)
      tone(next, 110.2, 110, .05, 4.27, .23, score, .46)
    }
    if (battle) {
      if (bar === 0 || bar === 6 || bar === 10) drum(next, 72, bar === 0 ? .29 : .17)
      if (bar === 3 || bar === 7 || bar === 12 || pos === 31) drum(next, 116, random(.08, .14), -.25)
      if (bar === 14) rush(next, 4300, 760, .06, .42, .3, .04, score)
    }
    next += battle ? .296 : .51
    beat++
  }
}

export function cue(name) {
  if (!audible()) return
  const t = audio.currentTime
  switch (name) {
    case 'select':
    case 'back':
      tone(t, name === 'back' ? 510 : 760, 350, .105, .122)
      rush(t, 3100, 800, .14, .09)
      break
    case 'ready':
      pluck(t, pitches[5], -.15, .29, sfx)
      pluck(t + .085, pitches[8], .18, .24, sfx)
      break
    case 'round':
    case 'start':
      drum(t, 74, .41, 0, sfx)
      gong(t + .07, name === 'round' ? 146.83 : 110, .18)
      break
    case 'victory':
    case 'defeat': {
      const win = name === 'victory'
      gong(t, win ? 146.83 : 73.41, .2)
      const notes = win ? [3, 5, 7, 8, 10] : [5, 2, 1, 0]
      notes.forEach((n, i) => pluck(t + .23 + i * (win ? .16 : .32), pitches[n], i * .12 - .24, .24, sfx))
      break
    }
  }
}
export function effect(e) {
  if (!audible() || mode === 'pause' || !e) return
  const t = audio.currentTime
  const p = Number.isFinite(e.x) ? Math.min(.59, Math.max(-.59, (e.x - 600) / 960)) : 0
  const weight = e.knock || e.move === 'heavy' || e.type === 'break'
  const pitch = random(.93, 1.07)
  switch (e.type) {
    case 'jump':
      rush(t, 450, 1800, .17, .245, p, .026)
      break
    case 'roll':
      rush(t, 1230, 280, .27, .44, p, .07)
      rush(t + .12, 340, 940, .18, .25, p)
      break
    case 'land':
      drum(t, 91 * pitch, .164, p, sfx)
      rush(t + .015, 2200, 590, .17, .23, p)
      break
    case 'swing': {
      const foot = ['kick', 'fly', 'sweep'].includes(e.move)
      const length = weight ? .39 : e.move === 'thrust' ? .3 : .21
      rush(t, (foot ? 880 : 2580) * pitch, 260, weight ? .43 : .3, length, p, length * .31)
      if (!foot) tone(t + .03, 1620 * pitch, 490, .044, length, p, sfx, .04)
      break
    }
    case 'throw':
      for (let i = 0; i < (e.kind === 1 ? 3 : 1); i++) {
        const at = t + i * .045
        rush(at, 3850, 920, .24, .21, p, .03)
        tone(at, (e.kind === 2 ? 1030 : 2420) * pitch, 610, .061, .148, p)
      }
      break
    case 'cast':
      if (e.kind === 1) {
        for (let i = 0; i < 5; i++) tone(t + i * .04, 1300 + i * 335, 1480 + i * 335, .059, .66, p)
        rush(t, 1000, 5800, .26, .48, p, .08)
      } else if (e.kind === 2) {
        drum(t, 69, .34, p, sfx)
        for (const d of [0, .035, .12, .23]) rush(t + d, 5400, 190, random(.26, .42), .27, p)
      } else {
        rush(t, 300, 1370, .62, .77, p, .07)
        tone(t, 195, 55, .28, .58, p, sfx, .053)
      }
      break
    case 'parry':
    case 'block': {
      const loud = e.type === 'parry'
      rush(t, 4800, 1140, .38, .16, p)
      tone(t, 316, 95, .18, .22, p)
      for (const hz of [970, 1550, 2680]) tone(t, hz * pitch, hz * pitch, loud ? .083 : .048, loud ? .97 : .42, p)
      break
    }
    case 'break':
    case 'hit':
      drum(t, (weight ? 61 : 94) * pitch, weight ? .47 : .33, p, sfx)
      rush(t, 2620, 174, .57, .22, p)
      if (weight) rush(t + .035, 890, 120, .44, .45, p, .025)
      if (e.type === 'break' || e.move === 'star') {
        tone(t, 1770, 1510, .081, .45, p)
        tone(t + .037, 2820, 2210, .055, .39, p)
      }
      break
  }
}
