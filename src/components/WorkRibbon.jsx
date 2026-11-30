import { useEffect, useRef, useState } from 'react'
import {
  CanvasTexture,
  Fog,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  WebGLRenderer,
} from 'three'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { animate as anime } from 'animejs'
import { engagements } from '../data/content'
import { prefersReducedMotion } from '../lib/reveals'
import { createPlateCanvas } from '../lib/plateTexture'

gsap.registerPlugin(ScrollTrigger)

const plates = engagements
const STEP = (Math.PI * 2) / plates.length
const BACKGROUND = 0x0f0d0a

/**
 * Ways to work, as a real three.js scene.
 *
 * Five plates sit on a ring facing outward. GSAP ScrollTrigger pins the stage
 * and drives the ring in 72° steps: each plate is held square to the camera for
 * 55% of its step and only turns for the last 45%, so nothing rests mid-rotation.
 * Lenis (see useLenis) smooths the scroll that feeds ScrollTrigger, and anime.js
 * ticks the counter each time a plate settles.
 *
 * Reduced motion, or a browser without WebGL, gets the flat grid instead.
 */
export default function WorkRibbon() {
  const root = useRef(null)
  const stage = useRef(null)
  const mount = useRef(null)
  const counter = useRef(null)
  const [flat, setFlat] = useState(() => prefersReducedMotion())

  useEffect(() => {
    if (flat) return

    const host = mount.current
    const stageEl = stage.current
    if (!host || !stageEl) return

    let renderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setFlat(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    const scene = new Scene()
    scene.fog = new Fog(BACKGROUND, 1, 2000)

    const camera = new PerspectiveCamera(30, 1, 1, 20000)
    const ring = new Group()
    scene.add(ring)

    const render = () => renderer.render(scene, camera)

    let cancelled = false
    let radius = 1
    let resizeFrame = 0

    const disposePlates = () => {
      while (ring.children.length) {
        const mesh = ring.children.pop()
        mesh.geometry.dispose()
        mesh.material.map.dispose()
        mesh.material.dispose()
      }
    }

    const rebuild = () => {
      const width = host.clientWidth
      const height = host.clientHeight
      if (!width || !height) return

      const compact = window.innerWidth <= 700
      let plateW = Math.min(compact ? window.innerWidth * 0.78 : width * 0.46, compact ? 360 : 620)
      let plateH = plateW * (compact ? 4 / 3 : 3 / 4)
      const maxH = height * 0.78
      if (plateH > maxH) {
        const fit = maxH / plateH
        plateW *= fit
        plateH *= fit
      }

      renderer.setSize(width, height, false)
      camera.aspect = width / height
      radius = plateW / 2 / Math.tan(Math.PI / 5) + Math.max(12, plateW * 0.03)

      // Back the camera off until the front plate covers 72% of the stage height.
      const camZ = radius + plateH / (2 * 0.72 * Math.tan((camera.fov * Math.PI) / 360))
      camera.position.set(0, 0, camZ)
      camera.lookAt(0, 0, radius)
      camera.updateProjectionMatrix()
      scene.fog.near = camZ
      scene.fog.far = camZ + radius * 2.4

      disposePlates()

      const textureScale = Math.min(2, 2048 / plateW)
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()

      plates.forEach((plate, i) => {
        const texture = new CanvasTexture(
          createPlateCanvas(plate, { width: plateW, height: plateH, scale: textureScale }),
        )
        texture.colorSpace = SRGBColorSpace
        texture.anisotropy = Math.min(8, maxAnisotropy)
        texture.minFilter = LinearMipmapLinearFilter

        const mesh = new Mesh(
          new PlaneGeometry(plateW, plateH),
          new MeshBasicMaterial({ map: texture, toneMapped: false }),
        )
        const angle = i * STEP
        mesh.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
        mesh.rotation.y = angle
        ring.add(mesh)
      })

      render()
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        renderer.setAnimationLoop(entry.isIntersecting ? render : null)
      },
      { rootMargin: '240px' },
    )
    io.observe(host)

    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(rebuild)
    })
    ro.observe(host)

    rebuild()

    // Canvas type needs the webfonts; repaint once they have landed.
    Promise.all([
      document.fonts.load('500 40px "Bricolage Grotesque"'),
      document.fonts.load('400 14px "Geist"'),
      document.fonts.load('400 10px "JetBrains Mono"'),
    ])
      .catch(() => {})
      .then(() => {
        if (!cancelled) rebuild()
      })

    let currentStep = 1

    const tick = (step) => {
      if (!counter.current) return
      counter.current.textContent = String(step).padStart(2, '0')
      anime(counter.current, {
        y: [7, 0],
        opacity: [0.15, 1],
        duration: 480,
        ease: 'out(3)',
      })
    }

    const ctx = gsap.context(() => {
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: root.current,
          start: 'top top',
          end: '+=200%',
          pin: stageEl,
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const step =
              Math.min(plates.length, Math.round(self.progress * (plates.length - 1)) + 1) || 1
            if (step === currentStep) return
            currentStep = step
            tick(step)
          },
        },
      })

      // One step per plate: 55% held square, 45% turning to the next.
      for (let i = 0; i < plates.length - 1; i += 1) {
        timeline.to(
          ring.rotation,
          { y: -(i + 1) * STEP, duration: 0.45, ease: 'power2.inOut' },
          i + 0.55,
        )
      }
    }, root)

    return () => {
      cancelled = true
      io.disconnect()
      ro.disconnect()
      cancelAnimationFrame(resizeFrame)
      ctx.revert()
      renderer.setAnimationLoop(null)
      disposePlates()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [flat])

  return (
    <section className={`ribbon${flat ? ' is-flat' : ''}`} ref={root} aria-label="Ways to work">
      <div className="ribbon-stage" ref={stage}>
        <div className="ribbon-head">
          <span className="kicker">03B — Ways to work</span>
          <span className="ribbon-count">
            <span className="ribbon-count-digit" ref={counter}>
              01
            </span>
            <i>/</i>
            {String(plates.length).padStart(2, '0')}
          </span>
        </div>

        <div className="ribbon-viewport">
          <div className="ribbon-canvas" ref={mount} aria-hidden="true" />

          <div className="ribbon-flat">
            {plates.map((plate) => (
              <article className="ribbon-card" key={plate.id}>
                <div className="ribbon-card-inner">
                  <span className="ribbon-card-index">
                    {plate.index} · {plate.duration}
                  </span>
                  <h3>{plate.title}</h3>
                  <p className="ribbon-card-body">{plate.body}</p>
                  <ul className="ribbon-card-gives">
                    {plate.gives.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="ribbon-meta">
                  <span>{plate.title}</span>
                  <span>{plate.duration}</span>
                </div>
              </article>
            ))}
          </div>
        </div>

        <p className="ribbon-note">
          <span className="status-dot" />
          Scroll to turn the ribbon · five ways in
        </p>
      </div>

      <ul className="ribbon-sr">
        {plates.map((plate) => (
          <li key={plate.id}>
            {plate.index} — {plate.title}, {plate.duration}. {plate.body} Includes:{' '}
            {plate.gives.join(', ')}.
          </li>
        ))}
      </ul>
    </section>
  )
}
