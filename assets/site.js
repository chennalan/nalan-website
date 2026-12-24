(() => {
  const root = document.documentElement
  const prefsKey = 'nalan-preferences'
  const defaults = { theme: 'system', fontSize: 14, width: 'standard', smooth: true, motion: true }
  let preferences = { ...defaults }
  try {
    preferences = { ...defaults, ...(JSON.parse(localStorage.getItem(prefsKey) || '{}')) }
  } catch {}

  const systemDark = matchMedia('(prefers-color-scheme: dark)')
  const applyPreferences = () => {
    const dark = preferences.theme === 'dark' || (preferences.theme === 'system' && systemDark.matches)
    if (dark) root.dataset.theme = 'dark'
    else delete root.dataset.theme
    root.dataset.contentWidth = preferences.width
    root.style.setProperty('--reading-font-size', `${preferences.fontSize}px`)
    root.dataset.motion = preferences.motion ? 'on' : 'off'
    root.dataset.smooth = preferences.smooth ? 'on' : 'off'
    try { localStorage.setItem(prefsKey, JSON.stringify(preferences)) } catch {}
    syncPreferenceControls()
  }

  const syncPreferenceControls = () => {
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.classList.toggle('selected', button.dataset.themeChoice === preferences.theme)
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === preferences.theme))
    })
    document.querySelectorAll('[data-width-choice]').forEach((button) => {
      button.classList.toggle('selected', button.dataset.widthChoice === preferences.width)
      button.setAttribute('aria-pressed', String(button.dataset.widthChoice === preferences.width))
    })
    const range = document.querySelector('[data-font-size]')
    if (range) range.value = String(preferences.fontSize)
    document.querySelector('[data-preference="smooth"]')?.toggleAttribute('checked', preferences.smooth)
    document.querySelector('[data-preference="motion"]')?.toggleAttribute('checked', preferences.motion)
  }

  const preferencesPanel = document.querySelector('[data-preferences-panel]')
  const openPreferences = () => {
    if (!preferencesPanel) return
    preferencesPanel.setAttribute('aria-hidden', 'false')
    document.querySelector('.preferences-toggle')?.setAttribute('aria-expanded', 'true')
    document.body.classList.add('preferences-open')
    syncPreferenceControls()
  }
  const closePreferences = () => {
    if (!preferencesPanel) return
    preferencesPanel.setAttribute('aria-hidden', 'true')
    document.querySelector('.preferences-toggle')?.setAttribute('aria-expanded', 'false')
    document.body.classList.remove('preferences-open')
  }
  document.querySelector('.preferences-toggle')?.addEventListener('click', openPreferences)
  document.querySelectorAll('[data-preferences-close]').forEach((node) => node.addEventListener('click', closePreferences))
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePreferences()
  })
  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    button.addEventListener('click', () => { preferences.theme = button.dataset.themeChoice; applyPreferences() })
  })
  document.querySelectorAll('[data-width-choice]').forEach((button) => {
    button.addEventListener('click', () => { preferences.width = button.dataset.widthChoice; applyPreferences() })
  })
  document.querySelector('[data-font-size]')?.addEventListener('input', (event) => {
    preferences.fontSize = Number(event.target.value)
    applyPreferences()
  })
  document.querySelector('[data-preference="smooth"]')?.addEventListener('change', (event) => {
    preferences.smooth = event.target.checked
    applyPreferences()
  })
  document.querySelector('[data-preference="motion"]')?.addEventListener('change', (event) => {
    preferences.motion = event.target.checked
    applyPreferences()
  })
  systemDark.addEventListener('change', () => {
    if (preferences.theme === 'system') applyPreferences()
  })
  applyPreferences()

  const progress = document.querySelector('[data-reading-progress]')
  if (progress) {
    const label = document.querySelector('[data-progress-label]')
    const article = document.querySelector('.article-column')
    const headings = [...document.querySelectorAll('.prose h2[id],.prose h3[id],.prose h4[id]')]
    const links = [...document.querySelectorAll('[data-toc-link]')]
    const topProgress = document.querySelector('[data-reading-progress-top]')
    const ticks = [...document.querySelectorAll('[data-reading-tick]')]

    const metrics = () => {
      const startY = article.getBoundingClientRect().top + scrollY
      const endY = startY + article.offsetHeight - innerHeight
      return { startY, endY, span: Math.max(1, endY - startY) }
    }

    // Place each chapter tick where that chapter actually sits in the article,
    // measured against the same scroll range the progress line uses. A tick
    // lights up exactly when the line reaches it.
    const layoutTicks = () => {
      if (!article || !ticks.length) return
      const { startY, span } = metrics()
      ticks.forEach((tick, i) => {
        if (tick.dataset.progressTick !== undefined) {
          tick.style.left = `${tick.dataset.progressTick}%`
          return
        }
        const heading = headings[i]
        if (!heading) return
        const headingY = heading.getBoundingClientRect().top + scrollY - 150
        const at = Math.min(100, Math.max(0, (headingY - startY) / span * 100))
        tick.style.left = `${at}%`
      })
    }

    const update = () => {
      if (!article) return
      const { startY, endY, span } = metrics()
      const amount = endY > startY ? Math.min(100, Math.max(0, (scrollY - startY) / span * 100)) : 100
      progress.style.width = `${amount}%`
      if (topProgress) topProgress.style.width = `${amount}%`
      if (label) label.textContent = `${Math.round(amount)}%`

      let current = 0
      headings.forEach((heading, i) => {
        if (heading.getBoundingClientRect().top <= 150) current = i + 1
      })
      links.forEach((link, i) => link.classList.toggle('active', i === current))
      const finished = amount >= 99.5
      // Segment ticks (articles without chapters) light up by progress;
      // chapter ticks keep following the current heading.
      const segmentAt = ticks.map((tick) => tick.dataset.progressTick === undefined ? null : Number(tick.dataset.progressTick))
      const currentSegment = segmentAt.reduce((acc, at, i) => at !== null && amount >= at - 0.5 ? i : acc, -1)
      ticks.forEach((tick, i) => {
        const isSegment = segmentAt[i] !== null
        const done = isSegment ? finished || i < currentSegment : finished || i < current - 1
        const isCurrent = isSegment ? !finished && i === currentSegment : !finished && i === current - 1
        tick.classList.toggle('is-done', done)
        tick.classList.toggle('is-current', isCurrent)
        if (isCurrent) tick.setAttribute('aria-current', 'true')
        else tick.removeAttribute('aria-current')
      })
    }

    let ticking = false
    const requestUpdate = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => { ticking = false; update() })
    }

    addEventListener('scroll', requestUpdate, { passive: true })
    addEventListener('resize', () => { layoutTicks(); requestUpdate() })
    addEventListener('load', () => { layoutTicks(); update() })
    layoutTicks()
    update()
    ticks.forEach((tick) => {
      if (tick.dataset.progressTick === undefined) return
      tick.addEventListener('click', () => {
        const { startY, span } = metrics()
        scrollTo({ top: startY + span * Number(tick.dataset.progressTick) / 100, behavior: preferences.smooth ? 'smooth' : 'auto' })
      })
    })
    document.querySelectorAll('[data-top]').forEach((button) => button.addEventListener('click', () => scrollTo({ top: 0, behavior: preferences.smooth ? 'smooth' : 'auto' })))
    document.querySelectorAll('[data-toc-link]').forEach((link) => link.addEventListener('click', () => {
      document.querySelectorAll('[data-toc-link]').forEach((item) => item.classList.remove('active'))
      link.classList.add('active')
    }))
  }

  function makeElement(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    return node
  }

  function enhancePhotos() {
    const grid = document.querySelector('[data-photo-grid]')
    if (!grid) return
    const tiles = [...grid.querySelectorAll('.photo-tile')]
    const pagination = document.querySelector('[data-photo-pagination]')
    const yearSelect = document.querySelector('[data-photo-year]')
    const monthSelect = document.querySelector('[data-photo-month]')
    const count = document.querySelector('[data-photo-count]')
    const reset = document.querySelector('[data-photo-reset]')
    const pageSize = 18
    let page = 1
    let active = -1
    let visibleTiles = tiles

    const overlay = makeElement('div', 'photo-lightbox')
    overlay.setAttribute('aria-hidden', 'true')
    overlay.innerHTML = '<button class="photo-lightbox-close" type="button" aria-label="关闭">×</button><button class="photo-lightbox-prev" type="button" aria-label="上一张">‹</button><figure><img alt=""><figcaption><strong></strong><span></span><small></small></figcaption></figure><button class="photo-lightbox-next" type="button" aria-label="下一张">›</button>'
    document.body.append(overlay)
    const image = overlay.querySelector('img')
    const title = overlay.querySelector('figcaption strong')
    const meta = overlay.querySelector('figcaption span')
    const description = overlay.querySelector('figcaption small')

    const render = () => {
      const year = yearSelect?.value || ''
      const month = monthSelect?.value || ''
      visibleTiles = tiles.filter(tile => (!year || tile.dataset.year === year) && (!month || tile.dataset.month === month))
      const totalPages = Math.max(1, Math.ceil(visibleTiles.length / pageSize))
      page = Math.max(1, Math.min(totalPages, page))
      tiles.forEach(tile => { tile.hidden = true })
      visibleTiles.forEach((tile, index) => { tile.hidden = index < (page - 1) * pageSize || index >= page * pageSize })
      if (count) count.textContent = visibleTiles.length + ' 张照片'
      if (!pagination) return
      pagination.innerHTML = ''
      if (totalPages <= 1) return
      const add = (label, target, disabled, selected) => {
        const button = makeElement('button', selected ? 'selected' : '', label)
        button.type = 'button'; button.disabled = disabled
        if (selected) button.setAttribute('aria-current', 'page')
        button.addEventListener('click', () => { page = target; render() })
        pagination.append(button)
      }
      add('‹', page - 1, page === 1, false)
      for (let i = 1; i <= totalPages; i += 1) add(String(i), i, false, i === page)
      add('›', page + 1, page === totalPages, false)
    }

    const open = (tile) => {
      active = visibleTiles.indexOf(tile)
      if (active < 0) return
      const img = tile.querySelector('img')
      image.src = img.currentSrc || img.src
      image.alt = img.alt
      title.textContent = tile.querySelector('figcaption strong')?.textContent || img.alt
      meta.textContent = tile.querySelector('figcaption span')?.textContent || ''
      description.textContent = tile.querySelector('figcaption small')?.textContent || ''
      overlay.setAttribute('aria-hidden', 'false')
      document.body.classList.add('photo-lightbox-open')
    }
    const close = () => { overlay.setAttribute('aria-hidden', 'true'); document.body.classList.remove('photo-lightbox-open') }
    const move = (delta) => { if (visibleTiles.length) open(visibleTiles[(active + delta + visibleTiles.length) % visibleTiles.length]) }
    tiles.forEach(tile => {
      tile.addEventListener('click', event => {
        if (event.target.closest('.photo-detail-link')) return
        open(tile)
      })
      tile.querySelector('.photo-detail-link')?.addEventListener('click', event => event.stopPropagation())
      tile.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(tile) } })
    })
    yearSelect?.addEventListener('change', () => { page = 1; render() })
    monthSelect?.addEventListener('change', () => { page = 1; render() })
    reset?.addEventListener('click', () => { if (yearSelect) yearSelect.value = ''; if (monthSelect) monthSelect.value = ''; page = 1; render() })
    overlay.querySelector('.photo-lightbox-close').addEventListener('click', close)
    overlay.querySelector('.photo-lightbox-prev').addEventListener('click', () => move(-1))
    overlay.querySelector('.photo-lightbox-next').addEventListener('click', () => move(1))
    overlay.addEventListener('click', event => { if (event.target === overlay) close() })
    document.addEventListener('keydown', event => { if (overlay.getAttribute('aria-hidden') !== 'false') return; if (event.key === 'Escape') close(); if (event.key === 'ArrowLeft') move(-1); if (event.key === 'ArrowRight') move(1) })
    render()
  }

  enhancePhotos()

  // Photo library filters are handled inside enhancePhotos.

  function enhanceRecords(grid) {
    const cards = [...grid.querySelectorAll(':scope > .collection-item')]
    if (!cards.length) return
    const viewport = makeElement('div', 'record-viewport')
    const stack = makeElement('ul', 'record-stack')
    stack.setAttribute('aria-label', '正在播放的唱片收藏')
    const caption = makeElement('p', 'record-caption')
    caption.setAttribute('aria-live', 'polite')
    const title = makeElement('strong', 'record-caption-title')
    const artist = makeElement('span', 'record-caption-artist')
    caption.append(title, artist)
    const items = cards.map((card, index) => {
      const image = card.querySelector('img')
      const album = card.querySelector('span')?.textContent?.trim() || ''
      const performer = card.querySelector('small')?.textContent?.trim() || ''
      const item = makeElement('li', 'record-item')
      const link = makeElement('a', 'record-card')
      link.href = card.href
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.setAttribute('aria-label', `${album} — ${performer}`)
      link.dataset.recordIndex = String(index)
      if (image) {
        const cover = image.cloneNode(true)
        cover.alt = ''
        cover.className = 'record-cover'
        link.append(cover)
      }
      item.append(link)
      item.dataset.recordIndex = String(index)
      item.dataset.album = album
      item.dataset.artist = performer
      stack.append(item)
      return item
    })
    viewport.append(stack)
    grid.replaceWith(viewport, caption)

    let active = Math.floor(items.length / 2)
    let dragStart = null
    let suppressClick = false
    const update = (next, animate = true) => {
      active = Math.max(0, Math.min(items.length - 1, next))
      viewport.dataset.motion = animate ? 'settled' : 'instant'
      items.forEach((item, index) => {
        const distance = index - active
        if (index === active) item.setAttribute('data-active', '')
        else item.removeAttribute('data-active')
        item.style.setProperty('--record-offset', `${distance * 37}px`)
        item.style.setProperty('--record-rise', `${Math.abs(distance) * 3}px`)
        item.style.setProperty('--record-tilt', `${distance * -2.4}deg`)
        item.style.setProperty('--record-scale', index === active ? '1' : `${Math.max(0.88, 1 - Math.abs(distance) * 0.018)}`)
        item.style.zIndex = String(items.length - Math.abs(distance))
      })
      title.textContent = items[active].dataset.album || ''
      artist.textContent = items[active].dataset.artist || ''
    }
    update(active, false)

    stack.addEventListener('click', (event) => {
      const link = event.target.closest('.record-card')
      if (!link) return
      const index = Number(link.dataset.recordIndex)
      if (suppressClick) {
        event.preventDefault()
        suppressClick = false
      } else if (index !== active) {
        event.preventDefault()
        update(index)
      }
    })
    viewport.addEventListener('pointerdown', (event) => {
      dragStart = event.clientX
    })
    document.addEventListener('pointerup', (event) => {
      if (dragStart === null) return
      const delta = event.clientX - dragStart
      if (Math.abs(delta) > 24) {
        const steps = Math.max(1, Math.round(Math.abs(delta) / 74))
        update(active + (delta < 0 ? steps : -steps))
        suppressClick = true
        setTimeout(() => { suppressClick = false }, 250)
      }
      dragStart = null
    })
    document.addEventListener('pointercancel', () => { dragStart = null })
    viewport.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); update(active - 1) }
      if (event.key === 'ArrowRight') { event.preventDefault(); update(active + 1) }
      if (event.key === 'Home') { event.preventDefault(); update(0) }
      if (event.key === 'End') { event.preventDefault(); update(items.length - 1) }
    })
  }

  function enhanceBooks(grid) {
    const cards = [...grid.querySelectorAll(':scope > .collection-item')]
    if (!cards.length) return
    const shelf = makeElement('ul', 'book-shelf')
    shelf.setAttribute('aria-label', '珍藏书架，选择一本书展开封面')
    const annotation = makeElement('p', 'book-annotation')
    annotation.setAttribute('aria-live', 'polite')
    const title = makeElement('strong', 'book-annotation-title')
    const author = makeElement('span', 'book-annotation-author')
    annotation.append(title, author)
    const frames = cards.map((card, index) => {
      const image = card.querySelector('img')
      const name = card.querySelector('span')?.textContent?.trim() || ''
      const writer = card.querySelector('small')?.textContent?.trim() || ''
      const frame = makeElement('li', 'book-frame')
      const link = makeElement('a', 'book-inner')
      link.href = card.href
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.dataset.bookIndex = String(index)
      link.setAttribute('aria-label', `${name} — ${writer}`)
      const cover = makeElement('span', 'book-cover')
      if (image) {
        const art = image.cloneNode(true)
        art.alt = ''
        art.className = 'book-cover-art'
        cover.append(art)
      }
      const spine = makeElement('span', 'book-spine')
      spine.append(makeElement('span', 'book-spine-title', name), makeElement('span', 'book-spine-author', writer))
      link.append(cover, spine)
      frame.append(link)
      frame.dataset.bookIndex = String(index)
      frame.dataset.title = name
      frame.dataset.author = writer
      shelf.append(frame)
      return frame
    })
    const stage = makeElement('div', 'book-stage')
    stage.append(shelf)
    grid.replaceWith(stage, annotation)

    let active = 0
    const update = (next) => {
      active = (next + frames.length) % frames.length
      shelf.dataset.activeIndex = String(active)
      frames.forEach((frame, index) => {
        if (index === active) frame.setAttribute('data-active', '')
        else frame.removeAttribute('data-active')
        const link = frame.querySelector('.book-inner')
        link?.setAttribute('aria-current', index === active ? 'true' : 'false')
        if (link) link.tabIndex = index === active ? 0 : -1
      })
      title.textContent = frames[active].dataset.title || ''
      author.textContent = frames[active].dataset.author || ''
    }
    update(active)
    shelf.addEventListener('click', (event) => {
      const link = event.target.closest('.book-inner')
      if (!link) return
      const index = Number(link.dataset.bookIndex)
      if (index !== active) {
        event.preventDefault()
        update(index)
      }
    })
    shelf.addEventListener('keydown', (event) => {
      const current = event.target.closest('.book-inner')
      if (!current) return
      if (event.key === 'ArrowLeft') { event.preventDefault(); update(active - 1); shelf.querySelector(`[data-book-index="${active}"]`)?.focus() }
      if (event.key === 'ArrowRight') { event.preventDefault(); update(active + 1); shelf.querySelector(`[data-book-index="${active}"]`)?.focus() }
      if (event.key === 'Home') { event.preventDefault(); update(0); shelf.querySelector('[data-book-index="0"]')?.focus() }
      if (event.key === 'End') { event.preventDefault(); update(frames.length - 1); shelf.querySelector(`[data-book-index="${active}"]`)?.focus() }
    })
  }

  enhanceRecords(document.querySelector('.records-grid'))
  enhanceBooks(document.querySelector('.books-grid'))
})()
