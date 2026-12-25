// Your camera, with optional background blur and brightness.
//
// The camera runs through a small pipeline so the picture others get can change
// (blur on or off, brighter, another camera) without anyone having to reconnect.
// Background blur finds you in the picture with Google's MediaPipe selfie model,
// which ships with Lodge in public/blur/ and runs on this computer. Nothing leaves it.

const BLUR_PX = {light: 8, strong: 18}
const QUALITY = {
  '480': {width: 854, height: 480},
  '720': {width: 1280, height: 720},
  '1080': {width: 1920, height: 1080}
}

// ---------- the person finder (loaded the first time someone turns blur on) ----------

let segmenterPromise = null
function loadSegmenter() {
  if (segmenterPromise) return segmenterPromise
  segmenterPromise = (async () => {
    const base = new URL('blur/', document.baseURI).href
    const vision = await import(/* @vite-ignore */ `${base}vision_bundle.mjs`)
    const fileset = {wasmLoaderPath: `${base}vision_wasm_internal.js`, wasmBinaryPath: `${base}vision_wasm_internal.wasm`}
    // The processor, not the graphics card: the picture it looks at is tiny, and this keeps
    // the graphics card free for games and avoids slow read-backs.
    return vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {modelAssetPath: `${base}selfie_segmenter.tflite`, delegate: 'CPU'},
      runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true
    })
  })()
  segmenterPromise.catch(() => { segmenterPromise = null })
  return segmenterPromise
}

// ---------- drawing one frame ----------

function makePainter() {
  const out = document.createElement('canvas')
  const o = out.getContext('2d')
  const small = document.createElement('canvas') // what the person finder looks at
  const s = small.getContext('2d', {willReadFrequently: true})
  const mask = document.createElement('canvas') // where you are, as see-through pixels
  const mk = mask.getContext('2d')
  const person = document.createElement('canvas')
  const p = person.getContext('2d')
  const back = document.createElement('canvas') // the blurred room, drawn small (cheaper, looks the same)
  const b = back.getContext('2d')
  let soft = null // the mask from the last frame, to keep the edge steady
  let lastTs = 0

  const size = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h } }

  return {
    canvas: out,
    // Draws `src` (a video element or a VideoFrame) with the given look. Returns false if it couldn't.
    paint(src, w, h, look, segmenter) {
      if (!w || !h) return false
      size(out, w, h)
      const bright = look.bright && look.bright !== 100 ? `brightness(${look.bright}%)` : ''
      const blur = BLUR_PX[look.bg] || 0
      if (!blur) {
        o.filter = bright || 'none'
        o.drawImage(src, 0, 0, w, h)
        o.filter = 'none'
        return true
      }
      // The blurred room. Drawn at a quarter size, then stretched back up.
      const bw = Math.max(16, Math.round(w / 4)), bh = Math.max(9, Math.round(h / 4))
      size(back, bw, bh)
      b.filter = `blur(${blur / 4}px) ${bright}`.trim()
      b.drawImage(src, -2, -2, bw + 4, bh + 4)
      b.filter = 'none'
      o.imageSmoothingEnabled = true
      o.drawImage(back, 0, 0, w, h)
      if (!segmenter) return true // still loading: blur everything, so the room never shows
      // Find the person.
      const sw = 256, sh = Math.max(64, Math.round((256 * h) / w))
      size(small, sw, sh)
      s.drawImage(src, 0, 0, sw, sh)
      let ts = performance.now()
      if (ts <= lastTs) ts = lastTs + 1
      lastTs = ts
      let result
      try { result = segmenter.segmentForVideo(small, ts) } catch { return true }
      const m = result?.confidenceMasks?.[0]
      if (!m) return true
      const conf = m.getAsFloat32Array()
      const mw = m.width, mh = m.height
      if (!soft || soft.length !== conf.length) soft = new Float32Array(conf)
      size(mask, mw, mh)
      const img = mk.createImageData(mw, mh)
      for (let i = 0; i < conf.length; i++) {
        const v = soft[i] = soft[i] * 0.35 + conf[i] * 0.65
        // Firm up the edge: below 0.3 is room, above 0.7 is you.
        const a = Math.min(1, Math.max(0, (v - 0.3) / 0.4))
        img.data[i * 4 + 3] = a * 255
      }
      mk.putImageData(img, 0, 0)
      result.close?.()
      // Cut the sharp person out and lay them over the blurred room.
      size(person, w, h)
      p.globalCompositeOperation = 'copy'
      p.imageSmoothingEnabled = true
      p.imageSmoothingQuality = 'high'
      p.drawImage(mask, 0, 0, w, h) // stretching the small mask up gives a soft edge by itself
      p.filter = bright || 'none'
      p.globalCompositeOperation = 'source-in'
      p.drawImage(src, 0, 0, w, h)
      p.filter = 'none'
      p.globalCompositeOperation = 'source-over'
      o.drawImage(person, 0, 0)
      return true
    }
  }
}

// ---------- the camera ----------

// Opens the camera. `getLook()` is read on every frame, so changes show at once.
// Returns {stream, setLook(), switchCamera(), stop()}. `stream` is what others get.
export async function openCamera({getLook, onError}) {
  let look = getLook()
  const constraints = l => ({video: {
    ...(l.device ? {deviceId: {exact: l.device}} : {}),
    width: {ideal: QUALITY[l.quality]?.width || 1280},
    height: {ideal: QUALITY[l.quality]?.height || 720},
    frameRate: {ideal: 30}
  }})
  let raw = await navigator.mediaDevices.getUserMedia(constraints(look)).catch(err => {
    // A camera that was unplugged: fall back to any camera.
    if (look.device && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
      return navigator.mediaDevices.getUserMedia(constraints({...look, device: ''}))
    }
    throw err
  })
  const painter = makePainter()
  let segmenter = null
  let stopped = false
  let wantBlur = false
  const ensureSegmenter = () => {
    if (!BLUR_PX[look.bg] || segmenter || wantBlur) return
    wantBlur = true
    loadSegmenter().then(s => { segmenter = s }).catch(err => {
      wantBlur = false
      onError?.(err)
    })
  }
  ensureSegmenter()

  let output, run, onFrameEnd
  const breakout = typeof MediaStreamTrackProcessor === 'function' && typeof MediaStreamTrackGenerator === 'function'
  if (breakout) {
    // Chrome and Edge: frames are handled as they arrive, even while Lodge's window is behind a game.
    const gen = new MediaStreamTrackGenerator({kind: 'video'})
    const writer = gen.writable.getWriter()
    output = new MediaStream([gen])
    let reader = null
    run = async () => {
      const track = raw.getVideoTracks()[0]
      reader?.cancel().catch(() => {})
      const r = reader = new MediaStreamTrackProcessor({track}).readable.getReader()
      while (!stopped && r === reader) {
        const {value: frame, done} = await r.read().catch(() => ({done: true}))
        if (done || !frame) break
        look = getLook()
        ensureSegmenter()
        try {
          if (!BLUR_PX[look.bg] && (!look.bright || look.bright === 100)) {
            await writer.write(frame) // nothing to change: pass it straight on
            continue
          }
          const w = frame.displayWidth, h = frame.displayHeight
          if (painter.paint(frame, w, h, look, segmenter)) {
            const next = new VideoFrame(painter.canvas, {timestamp: frame.timestamp})
            frame.close()
            await writer.write(next)
          } else frame.close()
        } catch { try { frame.close() } catch {} }
      }
    }
    onFrameEnd = () => { reader?.cancel().catch(() => {}); writer.close().catch(() => {}); gen.stop() }
  } else {
    // Other browsers: draw on a canvas and send that.
    const el = document.createElement('video')
    el.muted = true
    el.playsInline = true
    el.srcObject = raw
    await el.play().catch(() => {})
    output = painter.canvas.captureStream(30)
    painter.paint(el, el.videoWidth || 1280, el.videoHeight || 720, look, null)
    const step = () => {
      if (stopped) return
      look = getLook()
      ensureSegmenter()
      painter.paint(el, el.videoWidth, el.videoHeight, look, segmenter)
      if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(step)
      else setTimeout(step, 33)
    }
    run = () => { el.srcObject = raw; el.play().catch(() => {}); step() }
    onFrameEnd = () => { el.srcObject = null }
  }
  output.getVideoTracks()[0].contentHint = 'motion'
  let ended = null
  const start = () => { raw.getVideoTracks()[0].onended = () => ended?.(); run() }
  start()

  return {
    stream: output,
    get raw() { return raw },
    // Another camera or picture size: swap what feeds the pipeline, keep what others get.
    async switchCamera() {
      look = getLook()
      const next = await navigator.mediaDevices.getUserMedia(constraints(look))
      const old = raw
      raw = next
      old.getVideoTracks()[0].onended = null
      start()
      old.getTracks().forEach(t => t.stop())
    },
    stop() {
      stopped = true
      onFrameEnd?.()
      raw.getTracks().forEach(t => t.stop())
      output.getTracks().forEach(t => t.stop())
    },
    onEnded(fn) { ended = fn }
  }
}
