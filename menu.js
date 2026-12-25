const STATES = ['loading', 'menu', 'intro', 'playing', 'paused']
const STATE_CLASSES = STATES.map(s => 'state-' + s)
const AUDIO_STORAGE_KEY = 'pruva.audio.v1'

const clampPct = value => {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}

export function createMenu(opts = {}) {
  const doc = globalThis.document
  const byId = id => doc?.getElementById?.(id) ?? null

  const loadingScreen = byId('loadingScreen')
  const loadBar = byId('loadBar')
  const loadStage = byId('loadStage')
  const loadPct = byId('loadPct')
  const startMenu = byId('startMenu')
  const startPlay = byId('startPlay')
  const startSettings = byId('startSettings')
  const startAudio = byId('startAudio')
  const startAudioLabel = byId('startAudioLabel')
  const startSoundIcon = byId('startSoundIcon')
  const overlay = byId('overlay')
  const panel = byId('panel')
  const atlas = byId('atlas')
  const resumeBtn = byId('resume')
  const backToMenuBtn = byId('backToMenu')
  const vesselSelect = byId('vessel')
  const audioBtn = byId('audio')
  const musicVol = byId('musicVol')
  const musicVolVal = byId('musicVolVal')
  const ambientVol = byId('ambientVol')
  const ambientVolVal = byId('ambientVolVal')

  const vesselPills = doc ? Array.from(doc.querySelectorAll('.vessel-pill[data-vessel]')) : []
  const tabButtons = doc ? Array.from(doc.querySelectorAll('[data-tab-btn]')) : []
  const tabPanels = doc ? Array.from(doc.querySelectorAll('[data-tab-panel]')) : []

  const playHandlers = new Set()
  if (typeof opts.onPlay === 'function') playHandlers.add(opts.onPlay)

  const cleanups = []
  let state = 'loading'
  let settingsOpen = false
  let openedFromMenu = false
  let disposed = false

  function listen(target, type, fn, options) {
    if (!target?.addEventListener) return
    target.addEventListener(type, fn, options)
    cleanups.push(() => target.removeEventListener(type, fn, options))
  }

  function applyBodyState(next) {
    const body = doc?.body
    if (!body?.classList) return
    for (const cls of STATE_CLASSES) body.classList.remove(cls)
    body.classList.add('state-' + next)
  }

  function syncSurfaces() {
    const isLoading = state === 'loading'
    if (loadingScreen) {
      loadingScreen.classList.toggle('hidden', !isLoading)
      loadingScreen.setAttribute('aria-hidden', String(!isLoading))
      loadingScreen.setAttribute('aria-busy', String(isLoading))
    }
    const showStart = state === 'menu'
    if (startMenu) {
      startMenu.classList.toggle('visible', showStart)
      startMenu.classList.toggle('behind-settings', showStart && settingsOpen)
      startMenu.setAttribute('aria-hidden', String(!showStart || settingsOpen))
    }
  }

  function setState(next) {
    if (disposed || !STATES.includes(next)) return state
    const prev = state
    state = next
    if (next !== 'paused' && !(next === 'menu' && settingsOpen)) {
      settingsOpen = false
      openedFromMenu = false
    }
    applyBodyState(next)
    syncSurfaces()
    if (prev !== next) opts.onStateChange?.(next, prev)
    return state
  }

  function setProgress(pct, label) {
    if (disposed) return
    const clamped = clampPct(pct)
    const rounded = Math.round(clamped)
    if (loadBar) {
      loadBar.style.width = clamped + '%'
      loadBar.setAttribute('aria-valuenow', String(rounded))
    }
    if (loadPct) loadPct.textContent = rounded + '%'
    if (label !== undefined && label !== null && loadStage) {
      loadStage.textContent = String(label)
    }
  }

  function syncVesselPills(vesselId) {
    const activeId = vesselId ?? vesselSelect?.value ?? 'fishing'
    for (const pill of vesselPills) {
      const match = pill.dataset.vessel === activeId
      pill.classList.toggle('active', match)
      pill.setAttribute('aria-pressed', String(match))
    }
  }

  function syncAudioToggle() {
    if (!startAudio || !audioBtn) return
    const on = audioBtn.getAttribute('aria-pressed') === 'true'
    startAudio.setAttribute('aria-pressed', String(on))
    startAudio.setAttribute('aria-label', on ? 'Sesi kapat' : 'Sesi aç')
    if (startAudioLabel) startAudioLabel.textContent = on ? 'Açık' : 'Kapalı'
    if (startSoundIcon) {
      startSoundIcon.setAttribute('d', on ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'm16 10 5 5m0-5-5 5')
    }
  }

  function syncRangeVisual(input, output) {
    if (!input) return
    const val = clampPct(input.value)
    input.style.setProperty('--val', val + '%')
    if (output) output.textContent = Math.round(val) + '%'
  }

  function initAudioSliders() {
    try {
      const raw = globalThis.localStorage?.getItem(AUDIO_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (musicVol && Number.isFinite(parsed?.music)) {
          musicVol.value = String(Math.round(clampPct(parsed.music * 100)))
        }
        if (ambientVol && Number.isFinite(parsed?.ambient)) {
          ambientVol.value = String(Math.round(clampPct(parsed.ambient * 100)))
        }
      }
    } catch {}
    syncRangeVisual(musicVol, musicVolVal)
    syncRangeVisual(ambientVol, ambientVolVal)
  }

  function activateTab(name) {
    if (!name) return
    for (const btn of tabButtons) {
      const active = btn.dataset.tabBtn === name
      btn.setAttribute('aria-selected', String(active))
      btn.tabIndex = active ? 0 : -1
    }
    for (const pane of tabPanels) {
      pane.hidden = pane.dataset.tabPanel !== name
    }
  }

  function openStartMenu() {
    if (disposed) return
    settingsOpen = false
    openedFromMenu = false
    if (overlay) overlay.hidden = true
    if (panel) panel.classList.remove('from-menu')
    if (resumeBtn) resumeBtn.textContent = 'Devam et'
    syncVesselPills()
    syncAudioToggle()
    setState('menu')
    // game-ui-ux: always focus primary action when screen opens
    const focusPlay = () => {
      if (!disposed && state === 'menu' && !settingsOpen && startMenu && !startMenu.inert) {
        try { startPlay?.focus?.({ preventScroll: true }) } catch {}
      }
    }
    focusPlay()
    globalThis.requestAnimationFrame?.(focusPlay)
    setTimeout(focusPlay, 80)
  }

  function ready() {
    if (disposed) return
    setProgress(100, 'Fener Koyu hazır')
    openStartMenu()
  }

  function openSettings(fromMenu = state === 'menu') {
    if (disposed) return
    openedFromMenu = Boolean(fromMenu)
    settingsOpen = true
    if (atlas) atlas.hidden = true
    if (panel) {
      panel.hidden = false
      panel.classList.toggle('from-menu', openedFromMenu)
    }
    if (overlay) overlay.hidden = false
    if (resumeBtn) resumeBtn.textContent = openedFromMenu ? 'Menüye dön' : 'Devam et'
    syncRangeVisual(musicVol, musicVolVal)
    syncRangeVisual(ambientVol, ambientVolVal)
    if (openedFromMenu) {
      if (state !== 'menu') setState('menu')
      else syncSurfaces()
    } else {
      setState('paused')
    }
    opts.onOpenSettings?.(openedFromMenu)
    try {
      const activeTab = tabButtons.find(b => b.getAttribute('aria-selected') === 'true') || resumeBtn
      activeTab?.focus?.({ preventScroll: true })
    } catch {}
  }

  function closeSettings() {
    if (disposed) return
    const wasFromMenu = openedFromMenu
    const wasOpen = settingsOpen || state === 'paused'
    settingsOpen = false
    openedFromMenu = false
    if (overlay) overlay.hidden = true
    if (panel) panel.classList.remove('from-menu')
    if (resumeBtn) resumeBtn.textContent = 'Devam et'
    if (wasFromMenu) {
      setState('menu')
    } else if (state === 'paused') {
      setState('playing')
    } else {
      syncSurfaces()
    }
    if (wasOpen) opts.onCloseSettings?.(wasFromMenu)
    if (wasFromMenu && startSettings) {
      const restoreFocus = () => {
        if (!disposed && state === 'menu' && !settingsOpen && startMenu && !startMenu.inert) {
          try { startSettings.focus?.({ preventScroll: true }) } catch {}
        }
      }
      restoreFocus()
      globalThis.requestAnimationFrame?.(restoreFocus)
    }
  }

  function onPlay(cb) {
    if (typeof cb !== 'function') return () => {}
    playHandlers.add(cb)
    return () => playHandlers.delete(cb)
  }

  function triggerPlay() {
    if (disposed || state !== 'menu') return
    settingsOpen = false
    openedFromMenu = false
    if (overlay) overlay.hidden = true
    setState('intro')
    for (const cb of Array.from(playHandlers)) cb()
  }

  // Wire UI interactions
  listen(startPlay, 'click', triggerPlay)
  listen(startSettings, 'click', () => openSettings(true))
  listen(startAudio, 'click', () => {
    audioBtn?.click?.()
    syncAudioToggle()
  })

  listen(resumeBtn, 'click', () => {
    if (openedFromMenu && settingsOpen) closeSettings()
  })

  listen(backToMenuBtn, 'click', () => {
    openStartMenu()
    opts.onBackToMenu?.()
  })

  listen(overlay, 'click', event => {
    if (event.target === overlay && openedFromMenu && settingsOpen && (!atlas || atlas.hidden)) {
      closeSettings()
    }
  })

  const startCommands = [startPlay, startSettings, startAudio].filter(Boolean)
  listen(globalThis.window, 'keydown', event => {
    if (disposed || event.defaultPrevented) return
    if (event.key === 'Escape' && openedFromMenu && settingsOpen) {
      event.preventDefault()
      event.stopImmediatePropagation()
      closeSettings()
      return
    }
    // game-ui-ux: ArrowUp / ArrowDown navigation on Start Menu
    if (state === 'menu' && !settingsOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      const current = startCommands.indexOf(doc?.activeElement)
      const dir = event.key === 'ArrowDown' ? 1 : -1
      const next = current < 0 ? 0 : (current + dir + startCommands.length) % startCommands.length
      startCommands[next]?.focus?.()
    }
  }, true)

  for (const pill of vesselPills) {
    listen(pill, 'click', () => {
      const id = pill.dataset.vessel
      if (!id) return
      syncVesselPills(id)
      if (vesselSelect && vesselSelect.value !== id) {
        vesselSelect.value = id
        vesselSelect.dispatchEvent(new Event('change', { bubbles: true }))
      }
    })
  }
  listen(vesselSelect, 'change', () => syncVesselPills(vesselSelect.value))

  for (let i = 0; i < tabButtons.length; i++) {
    const btn = tabButtons[i]
    listen(btn, 'click', () => activateTab(btn.dataset.tabBtn))
    listen(btn, 'keydown', event => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      event.preventDefault()
      const dir = event.key === 'ArrowRight' ? 1 : -1
      const next = tabButtons[(i + dir + tabButtons.length) % tabButtons.length]
      activateTab(next.dataset.tabBtn)
      next.focus()
    })
  }

  listen(musicVol, 'input', () => syncRangeVisual(musicVol, musicVolVal))
  listen(musicVol, 'change', () => syncRangeVisual(musicVol, musicVolVal))
  listen(ambientVol, 'input', () => syncRangeVisual(ambientVol, ambientVolVal))
  listen(ambientVol, 'change', () => syncRangeVisual(ambientVol, ambientVolVal))

  if (audioBtn && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(syncAudioToggle)
    observer.observe(audioBtn, { attributes: true, attributeFilter: ['aria-pressed'] })
    cleanups.push(() => observer.disconnect())
  }

  // Immediate boot sync so HUD never flashes on startup
  applyBodyState('loading')
  syncSurfaces()
  syncVesselPills()
  syncAudioToggle()
  initAudioSliders()

  function dispose() {
    if (disposed) return
    disposed = true
    for (const fn of cleanups) {
      try { fn() } catch {}
    }
    cleanups.length = 0
    playHandlers.clear()
  }

  return {
    setProgress,
    ready,
    getState: () => state,
    setState,
    openStartMenu,
    openSettings,
    closeSettings,
    onPlay,
    isMenuOpen: () => state === 'loading' || state === 'menu' || state === 'paused' || settingsOpen,
    syncVesselPills,
    dispose
  }
}
