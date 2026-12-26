// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// A new strip is mounted whenever the provider group or search changes.
export function enableSwipe(strip:HTMLElement, adjacent:(step:number) => HTMLElement | undefined,
  turn:(step:number) => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let pointer:number | undefined
  let x = 0, y = 0, offset = 0, direction = 0, started = 0
  let preview:HTMLElement | undefined
  let dragging = false, settling = false
  const distance = () => strip.offsetWidth + 12

  strip.onpointerdown = event => {
    if (settling || !event.isPrimary || event.button !== 0) return
    pointer = event.pointerId
    started = event.timeStamp
    x = event.clientX
    y = event.clientY
    dragging = false
  }
  strip.onpointermove = event => {
    if (pointer !== event.pointerId) return
    const dx = event.clientX - x
    const dy = event.clientY - y
    if (!dragging) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return
      dragging = true
      if (Math.abs(dx) < Math.abs(dy) * 1.3) {
        pointer = undefined
        return
      }
      strip.setPointerCapture(event.pointerId)
    }
    const step = dx < 0 ? 1 : -1
    if (direction !== step) {
      preview?.remove()
      direction = step
      preview = adjacent(step)
      if (preview && !reduced.matches) {
        preview.inert = true
        preview.style.left = step > 0 ? 'calc(100% + 12px)' : 'calc(-100% - 12px)'
        strip.append(preview)
      }
    }
    // Resist pulling beyond the first or last page.
    offset = -step * (preview ? Math.min(Math.abs(dx), distance()) : Math.min(Math.abs(dx) / 5, 24))
    if (!reduced.matches) strip.style.transform = 'translateX(' + offset + 'px)'
  }

  function release(event:PointerEvent) {
    if (pointer !== event.pointerId) return
    pointer = undefined
    if (!dragging) return
    const threshold = event.timeStamp - started < 220 ? 38 : Math.min(64, strip.offsetWidth * 0.18)
    const commit = event.type === 'pointerup' && preview && Math.abs(offset) >= threshold
    function finish() {
      settling = false
      preview?.remove()
      preview = undefined
      strip.style.transform = ''
      if (commit && strip.isConnected) turn(direction)
      direction = 0
    }
    if (reduced.matches) return finish()
    settling = true
    const target = commit ? -direction * distance() : 0
    const animation = strip.animate([{transform:strip.style.transform}, {transform:'translateX(' + target + 'px)'}],
      {duration:155, easing:'cubic-bezier(.2,.7,.2,1)', fill:'forwards'})
    animation.onfinish = () => {
      animation.cancel()
      finish()
    }
  }
  strip.onpointerup = strip.onpointercancel = release
  // Touch implicitly captures the tapped row. Its loss of capture bubbles to the strip.
  strip.onlostpointercapture = event => {
    if (event.target === strip) release(event)
  }
  // A drag that snaps back must never activate a provider under the finger.
  strip.addEventListener('click', event => {
    if (event.detail && (dragging || settling)) event.stopPropagation()
  }, true)
}
