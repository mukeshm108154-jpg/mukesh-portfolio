const PAPER = '#f3f0e9'
const INK = '#16130f'
const INK_2 = '#423c33'
const MUTED = '#7c7568'
const ACCENT = '#b93a1e'

const DISPLAY = '"Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif'
const SANS = '"Geist", "Helvetica Neue", Arial, sans-serif'
const MONO = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace'

function trackedWidth(ctx, text, tracking) {
  let width = 0
  for (const char of text) width += ctx.measureText(char).width + tracking
  return Math.max(0, width - tracking)
}

function drawTracked(ctx, text, x, y, tracking) {
  let cursor = x
  for (const char of text) {
    ctx.fillText(char, cursor, y)
    cursor += ctx.measureText(char).width + tracking
  }
  return cursor - x
}

function wrap(ctx, text, maxWidth) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * Paints one engagement plate at 4:3 (desktop) or 3:4 (compact) into a canvas
 * the WebGL plane can sample. Everything is laid out in CSS pixels and drawn
 * at `scale`, so the type stays sharp when a plate swings toward the camera.
 */
export function createPlateCanvas(plate, { width, height, scale = 2 }) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)

  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.textBaseline = 'alphabetic'

  const compact = width < 400
  const pad = compact ? 18 : Math.min(38, width * 0.055)
  const inner = width - pad * 2
  const metaH = compact ? 30 : 34

  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, width, height)

  // Index · duration
  const indexSize = compact ? 8 : 9
  ctx.font = `${indexSize}px ${MONO}`
  ctx.fillStyle = ACCENT
  const indexBaseline = pad + indexSize
  drawTracked(ctx, `${plate.index} · ${plate.duration}`, pad, indexBaseline, indexSize * 0.16)

  // Title
  const titleSize = compact
    ? Math.min(30, Math.max(22, width * 0.092))
    : Math.min(46, Math.max(28, width * 0.078))
  const titleLh = titleSize * 0.95
  ctx.font = `500 ${titleSize}px ${DISPLAY}`
  ctx.fillStyle = INK
  const titleLines = wrap(ctx, plate.title, Math.min(inner, titleSize * 7))
  let baseline = indexBaseline + titleSize * (compact ? 1.05 : 1.15)
  titleLines.forEach((line, i) => ctx.fillText(line, pad, baseline + i * titleLh))

  // Body
  baseline += (titleLines.length - 1) * titleLh + (compact ? 16 : 20)
  const bodySize = compact ? 12 : Math.min(15, Math.max(12.5, width * 0.0242))
  const bodyLh = bodySize * (compact ? 1.5 : 1.55)
  ctx.font = `400 ${bodySize}px ${SANS}`
  ctx.fillStyle = INK_2
  const bodyLines = wrap(ctx, plate.body, Math.min(inner, bodySize * 17.6))
  bodyLines.forEach((line, i) => ctx.fillText(line, pad, baseline + i * bodyLh))

  // What you get, anchored above the meta bar
  const givesSize = compact ? 7.5 : 8.5
  const givesLh = givesSize * 1.9
  const tracking = givesSize * (compact ? 0.06 : 0.09)
  const lastBaseline = height - metaH - pad - givesSize * 0.4
  const firstBaseline = lastBaseline - (plate.gives.length - 1) * givesLh

  ctx.font = `${givesSize}px ${MONO}`
  ctx.fillStyle = MUTED
  const textX = pad + (compact ? 10 : 12)
  plate.gives.forEach((item, i) => {
    const y = firstBaseline + i * givesLh
    ctx.fillStyle = ACCENT
    ctx.beginPath()
    ctx.arc(pad + 2, y - givesSize * 0.32, compact ? 1.8 : 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = MUTED
    drawTracked(ctx, item.toUpperCase(), textX, y, tracking)
  })

  // Meta bar
  ctx.strokeStyle = INK
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, height - metaH + 0.5)
  ctx.lineTo(width, height - metaH + 0.5)
  ctx.stroke()

  const metaSize = compact ? 7.5 : 8
  const metaTracking = metaSize * 0.12
  const metaBaseline = height - metaH / 2 + metaSize * 0.35
  ctx.font = `${metaSize}px ${MONO}`
  ctx.fillStyle = INK
  drawTracked(ctx, plate.title.toUpperCase(), pad, metaBaseline, metaTracking)
  ctx.fillStyle = MUTED
  const duration = plate.duration.toUpperCase()
  drawTracked(
    ctx,
    duration,
    width - pad - trackedWidth(ctx, duration, metaTracking),
    metaBaseline,
    metaTracking,
  )

  return canvas
}
