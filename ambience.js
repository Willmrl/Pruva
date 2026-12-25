const storageKey = 'pruva.audio.v1'
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback
const unit = n => Math.max(0, Math.min(1, finite(n)))
const random = (min, max) => min + Math.random() * (max - min)

function readVolumes(values, defaults) {
  return {
    music: unit(finite(values?.music, defaults.music)),
    ambient: unit(finite(values?.ambient, defaults.ambient))
  }
}

// Integrate white noise with a small leak. Crossfade the extra tail into
// the start so the loop boundary follows a continuous run of samples.
function brownNoise(audio) {
  const rate = audio.sampleRate
  const size = Math.floor(rate * 7)
  const fade = Math.floor(rate * 0.15)
  const buffer = audio.createBuffer(1, size, rate)
  const data = buffer.getChannelData(0)
  const leak = Math.exp(-2 * Math.PI * 42 / rate)
  const scale = 0.25 * Math.sqrt(1 - leak * leak)
  let value = 0
  for (let i = 0; i < size + fade; i++) {
    value = value * leak + random(-scale, scale)
    if (i < size) data[i] = value
    else {
      const j = i - size
      const mix = j / fade
      data[j] = value * (1 - mix) + data[j] * mix
    }
  }
  return buffer
}

function release(nodes, when = 0) {
  for (const node of nodes) {
    try { node.stop?.(when) } catch {}
    if (!when) {
      try { node.disconnect() } catch {}
    }
  }
  if (!when) nodes.clear()
}

function target(param, value, now, decay = 0.06) {
  param.setTargetAtTime(value, now, decay)
}

function makeGraph(audio, output, nodes) {
  function route(node, dest, group = nodes) {
    group.add(node)
    if (dest) node.connect(dest)
    return node
  }
  function gain(level, dest, group) {
    const node = route(audio.createGain(), dest, group)
    node.gain.value = level
    return node
  }
  function filter(type, hz, dest, group) {
    const node = route(audio.createBiquadFilter(), dest, group)
    node.type = type
    node.frequency.value = hz
    node.Q.value = -3
    return node
  }
  function pan(position, dest, group) {
    if (!audio.createStereoPanner) return dest
    const node = route(audio.createStereoPanner(), dest, group)
    node.pan.value = position
    return node
  }
  function echo(input, dest, seconds, position, amount) {
    const delay = route(audio.createDelay(1), pan(position, dest))
    delay.delayTime.value = seconds
    const damp = filter('lowpass', 1250, delay)
    input.connect(gain(amount, damp))
    delay.connect(gain(0.31, damp))
  }

  const music = gain(0, output)
  const ambient = gain(0, output)
  const input = filter('lowpass', 2100, gain(0.24, music))
  echo(input, music, 0.32, -0.55, 0.035)
  echo(input, music, 0.47, 0.55, 0.029)
  const air = filter('lowpass', 2350, ambient)
  echo(air, ambient, 0.145, -0.32, 0.081)
  echo(air, ambient, 0.216, 0.32, 0.058)

  const buffer = brownNoise(audio)
  function wash(low, high, period, depth, position) {
    const level = gain(0, pan(position, ambient))
    const breath = gain(1 - depth, level)
    const lfo = route(audio.createOscillator(), gain(depth, breath.gain))
    lfo.frequency.value = 1 / period
    const noise = route(audio.createBufferSource(),
      filter('highpass', low, filter('lowpass', high, breath)))
    noise.buffer = buffer
    noise.loop = true
    lfo.start()
    noise.start(0, random(0, 6))
    return level.gain
  }
  const surf = wash(85, 690, 8.1, 0.38, -0.13)
  const breeze = wash(145, 980, 11.7, 0.19, 0.17)
  const wake = wash(215, 1250, 5.6, 0.22, -0.24)

  // Gentle Aegean/Mediterranean Dorian pad (3 softly detuned lowpass voices)
  const padChords = [
    [146.83, 220.00, 261.63], // Dm7 feel (D3, A3, C4)
    [174.61, 220.00, 293.66], // Fmaj/Dm (F3, A3, D4)
    [130.81, 196.00, 246.94], // Cmaj7 (C3, G3, B3)
    [164.81, 196.00, 293.66]  // Em7 (E3, G3, D4)
  ]
  const duskChords = [
    [110.00, 164.81, 196.00], // Am7
    [130.81, 196.00, 220.00], // C6
    [146.83, 174.61, 220.00], // Dm
    [98.00, 146.83, 196.00]   // Gsus/5
  ]
  const pluckScale = [293.66, 329.63, 349.23, 392.00, 440.00, 523.25, 587.33]
  const padBus = gain(0.085, input)
  const padFilter = filter('lowpass', 720, padBus)
  const padBreath = gain(0.72, padFilter)
  const padLfo = route(audio.createOscillator(), gain(0.24, padBreath.gain))
  padLfo.frequency.value = 1 / 9.5
  const padVoices = padChords[0].map((hz, idx) => {
    const voiceGain = gain(idx === 0 ? 0.38 : 0.24, padBreath)
    const osc = route(audio.createOscillator(), voiceGain)
    osc.type = idx === 0 ? 'sine' : 'triangle'
    osc.frequency.value = hz
    if (osc.detune) osc.detune.value = (idx - 1) * 5.5
    osc.start()
    return osc
  })
  padLfo.start()

  function setPadChord(index, deep, now) {
    const bank = deep ? duskChords : padChords
    const chord = bank[index % bank.length]
    for (let i = 0; i < padVoices.length; i++) {
      target(padVoices[i].frequency, chord[i], now, 1.8)
    }
    target(padFilter.frequency, deep ? 490 : 760, now, 1.8)
  }

  // Each transient owns its envelope and routing until the source ends.
  const active = new Set()
  function pluck(now, deep) {
    if (active.size >= 14) return
    const group = new Set()
    active.add(group)
    try {
      const hz = pluckScale[Math.floor(Math.random() * pluckScale.length)] * (deep ? 0.5 : 1)
      const len = random(2.1, 3.6)
      const position = random(-0.55, 0.55)
      const envelope = gain(0, pan(position, input, group), group)
      const tone = filter('lowpass', deep ? 980 : 1480, envelope, group)
      const osc = route(audio.createOscillator(), tone, group)
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(hz, now)
      const over = route(audio.createOscillator(), gain(0.22, tone, group), group)
      over.type = 'sine'
      over.frequency.setValueAtTime(hz * 2, now)
      const end = now + len
      envelope.gain.setValueAtTime(0, now)
      envelope.gain.linearRampToValueAtTime(0.085, now + 0.032)
      envelope.gain.exponentialRampToValueAtTime(0.0001, end - 0.04)
      envelope.gain.linearRampToValueAtTime(0, end)
      osc.onended = () => {
        active.delete(group)
        release(group)
      }
      osc.start(now)
      over.start(now)
      osc.stop(end)
      over.stop(end)
    } catch {
      active.delete(group)
      release(group)
    }
  }

  function burst(start, length, attack, peak, position, cutoff, from, to, bend) {
    if (active.size >= 12) return
    const group = new Set()
    active.add(group)
    try {
      const envelope = gain(0, pan(position, air, group), group)
      const env = envelope.gain
      const tone = filter('lowpass', cutoff, envelope, group)
      const end = start + length
      env.setValueAtTime(0, start)
      env.linearRampToValueAtTime(peak, start + attack)
      env.exponentialRampToValueAtTime(0.00001, end - 0.012)
      env.linearRampToValueAtTime(0, end)
      let source
      if (from) {
        source = route(audio.createOscillator(), tone, group)
        source.frequency.setValueAtTime(from, start)
        if (bend) source.frequency.exponentialRampToValueAtTime(bend, start + length * 0.23)
        source.frequency.exponentialRampToValueAtTime(to, end)
      } else {
        source = route(audio.createBufferSource(), filter('highpass', 180, tone, group), group)
        source.buffer = buffer
      }
      source.onended = () => {
        active.delete(group)
        release(group)
      }
      if (from) source.start(start)
      else source.start(start, random(0, 6))
      source.stop(end)
    } catch {
      active.delete(group)
      release(group)
    }
  }

  function cue(name, arg, now) {
    if (name === 'gtaStep') {
      const step = Math.round(unit(finite(arg) / 2) * 2)
      burst(now, 0.21, 0.008, 0.094 + step * 0.008, 0, 410,
        160 + step * 12, 62 + step * 4, 87 + step * 6)
      burst(now, 0.245, 0.026, 0.39 + step * 0.04, (step - 1) * 0.14, 1180)
    } else if (name === 'npcStart') {
      // A single soft strike with a short, inharmonic ceramic overtone.
      burst(now, 0.84, 0.015, 0.032, 0, 950, 473, 465)
      burst(now, 0.31, 0.009, 0.007, 0.07, 1450, 1260, 1220)
      burst(now, 0.12, 0.008, 0.105, 0, 920)
    }
  }

  function bird(now, strength, distant) {
    const position = random(-0.72, 0.72)
    const pitch = distant ? random(510, 690) : random(990, 1270)
    const volume = strength * (distant ? 0.006 : 0.011)
    burst(now, distant ? 0.86 : 0.33, distant ? 0.1 : 0.036,
      volume, position, 1790, pitch, pitch * 0.84, pitch * random(1.12, 1.32))
    if (!distant && Math.random() < 0.52) {
      burst(now + random(0.19, 0.32), 0.24, 0.027, volume * 0.7,
        position, 1650, pitch * 1.1, pitch * 0.92, pitch * 1.2)
    }
  }

  return { audio, nodes, active, music, ambient, input, surf, breeze, wake, padBus, setPadChord, pluck, cue, bird }
}

export function createAmbience() {
  let volumes = { music: 0.45, ambient: 0.55 }
  try {
    volumes = readVolumes(JSON.parse(localStorage.getItem(storageKey)), volumes)
  } catch {}
  let graph = null
  let muted = false
  let nextBird = 0
  let nextChord = 0
  let nextPluck = 0
  let chordIdx = 0
  const weights = { forest: 0, shore: 0, sea: 0, town: 0 }
  const getVolumes = () => ({ ...volumes })
  const gains = () => muted ? { music: 0, ambient: 0 } : getVolumes()

  function sync() {
    if (!graph) return
    try {
      const now = graph.audio.currentTime
      const levels = gains()
      target(graph.music.gain, levels.music, now, 0.025)
      target(graph.ambient.gain, levels.ambient, now, 0.025)
    } catch {}
  }

  function attach(audio, masterGain) {
    try {
      if (!audio || audio.state === 'closed') return
      if (graph?.audio === audio) return graph.input
      const nodes = new Set()
      let fresh
      try {
        fresh = makeGraph(audio, masterGain ?? audio.destination, nodes)
      } catch {
        release(nodes)
        return
      }
      dispose()
      graph = fresh
      nextBird = audio.currentTime + random(4, 10)
      nextChord = audio.currentTime + random(9, 13)
      nextPluck = audio.currentTime + random(2.5, 5.5)
      chordIdx = 0
      sync()
      return graph.input
    } catch {}
  }

  function update(dt, t, ctx = {}) {
    ctx ??= {}
    const step = Math.min(0.1, unit(dt))
    const blend = -Math.expm1(-step / 0.92)
    const town = unit(ctx.townWeight)
    const gale = unit(ctx.gale)
    const dusk = unit(ctx.dusk)
    const speed = unit(finite(ctx.speed) / 14)
    const land = ctx.onLand && !ctx.inWater && !ctx.onDeck
    const near = unit(1 - Math.abs(finite(ctx.distToShore, 20)) / (land ? 32 : 24))
    const shore = near * near * (3 - 2 * near)
    const sea = land ? 0 : 1 - shore * (ctx.onDeck ? 0.65 : 0.87)
    weights.forest += (unit(ctx.treeDensity) - weights.forest) * blend
    weights.shore += (shore - weights.shore) * blend
    weights.sea += (sea - weights.sea) * blend
    weights.town += (town - weights.town) * blend
    if (!graph) return

    try {
      const { audio, surf, breeze, wake, input } = graph
      if (audio.state && audio.state !== 'running') return
      const now = audio.currentTime
      const calm = 1 - 0.37 * weights.town
      target(surf, weights.shore * calm * (0.32 + gale * 0.06), now)
      target(breeze, weights.sea * calm * (0.14 + gale * 0.085 + speed * 0.035), now)
      target(wake, weights.sea * calm * (0.065 + speed * 0.15 + gale * 0.035), now)
      target(input.frequency, 2100 - dusk * 650 - gale * 440, now, 1.4)
      const calmPad = 0.075 + 0.02 * (1 - gale * 0.4)
      target(graph.padBus.gain, calmPad * (muted || !volumes.music ? 0 : 1), now, 0.8)

      const deep = dusk > 0.52 || gale > 0.55
      if (!muted && volumes.music > 0.001) {
        if (now >= nextChord) {
          chordIdx = (chordIdx + 1) % 4
          graph.setPadChord(chordIdx, deep, now)
          nextChord = now + random(9.5, 14.5)
        }
        if (now >= nextPluck) {
          graph.pluck(now, deep)
          nextPluck = now + random(3.2, 6.8)
        }
      }

      // Audio time freezes during suspension, avoiding catch-up calls on resume.
      if (now < nextBird || muted || !volumes.ambient) return
      const { forest, town: village } = weights
      if (unit(ctx.rain) > 0.25 || gale > 0.55 || dusk > 0.72 ||
          Math.max(forest, village) < 0.08) {
        nextBird = now + random(3, 7)
        return
      }
      const distant = Math.random() * (forest + village) < village
      graph.bird(now, distant ? village : forest, distant)
      nextBird = now + (distant ? random(18, 39) : random(7, 21))
    } catch {}
  }

  function setVolumes(values) {
    volumes = readVolumes(values, volumes)
    sync()
    try { localStorage.setItem(storageKey, JSON.stringify(volumes)) } catch {}
  }

  function setMuted(value) {
    muted = !!value
    sync()
  }

  function playCue(name, arg) {
    if (!graph || muted || !volumes.ambient) return
    try {
      const { audio } = graph
      if (!audio.state || audio.state === 'running') graph.cue(name, arg, audio.currentTime)
    } catch {}
  }

  function getState() {
    return {
      attached: !!graph && graph.audio.state !== 'closed', muted, volumes: getVolumes(),
      weights: { ...weights }, gains: graph ? gains() : { music: 0, ambient: 0 }
    }
  }

  function dispose() {
    if (!graph) return
    const old = graph
    graph = null
    const cleanup = () => {
      for (const group of old.active) release(group)
      old.active.clear()
      release(old.nodes)
    }
    try {
      if (old.audio.state === 'running') {
        const now = old.audio.currentTime
        target(old.music.gain, 0, now, 0.008)
        target(old.ambient.gain, 0, now, 0.008)
        release(old.nodes, now + 0.09)
        setTimeout(cleanup, 150)
        return
      }
    } catch {}
    cleanup()
  }

  return { attach, update, setVolumes, getVolumes, setMuted, playCue, getState, dispose }
}
