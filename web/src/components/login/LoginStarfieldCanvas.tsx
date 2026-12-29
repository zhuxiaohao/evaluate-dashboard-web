import { useEffect, useRef } from 'react'
import { SCREEN, hexToRgba } from '../../constants/theme'

interface LoginStarfieldCanvasProps {
  /** 当前激活模块的强调色，用于驱动数据光包与指针磁吸连线的高亮色相 */
  accentHex: string
}

type StarDepth = 0.35 | 0.65 | 1

interface StarNode {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  phase: number
  speed: number
  depth: StarDepth
  baseAlpha: number
}

interface SignalPulse {
  fromIdx: number
  toIdx: number
  progress: number
  step: number
}

/** 节点基础色池：严格复用深色大屏设计令牌 */
const NODE_COLORS = [SCREEN.brand, SCREEN.cyan, SCREEN.green, SCREEN.purple, SCREEN.orange] as const
const DEPTH_LAYERS: readonly StarDepth[] = [0.35, 0.65, 1]
const SPRITE_SIZE = 32

/** 生成稳定的伪随机序列，避免每次重绘产生无序抖动 */
function createSeededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/** 预生成离屏发光精灵图，避免逐帧 createRadialGradient 分配开销 */
function buildGlowSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas')
  sprite.width = SPRITE_SIZE
  sprite.height = SPRITE_SIZE
  const sctx = sprite.getContext('2d')
  if (!sctx) return sprite
  const center = SPRITE_SIZE / 2
  const halo = sctx.createRadialGradient(center, center, 0, center, center, center)
  halo.addColorStop(0, hexToRgba(color, 0.92))
  halo.addColorStop(0.24, hexToRgba(color, 0.42))
  halo.addColorStop(1, hexToRgba(color, 0))
  sctx.fillStyle = halo
  sctx.beginPath()
  sctx.arc(center, center, center, 0, Math.PI * 2)
  sctx.fill()
  sctx.fillStyle = hexToRgba(color, 0.95)
  sctx.beginPath()
  sctx.arc(center, center, 2.2, 0, Math.PI * 2)
  sctx.fill()
  return sprite
}

/** 深空三层景深视差星轨画布：离屏精灵加速、磁吸连线与光包流动，支持移动端降耗与离屏休眠 */
export function LoginStarfieldCanvas({ accentHex }: LoginStarfieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const accentRef = useRef(accentHex)
  accentRef.current = accentHex

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      return
    }
    if (!ctx) return
    const context = ctx

    let width = window.innerWidth || 1440
    let height = window.innerHeight || 900
    let rafId = 0
    let running = true
    const pointer = { x: -9999, y: -9999, active: false }
    const parallax = { x: 0, y: 0, targetX: 0, targetY: 0 }
    let nodes: StarNode[] = []
    let pulses: SignalPulse[] = []
    let spriteMap = new Map<string, HTMLCanvasElement>()

    const initScene = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth || 1440
      height = window.innerHeight || 900
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (spriteMap.size === 0) {
        spriteMap = new Map(NODE_COLORS.map((color) => [color, buildGlowSprite(color)]))
      }

      const count = width < 768 ? 22 : width < 1200 ? 40 : 56
      const rand = createSeededRandom(20261222)
      nodes = Array.from({ length: count }, (_, idx) => {
        const depth = DEPTH_LAYERS[idx % DEPTH_LAYERS.length]
        const angle = rand() * Math.PI * 2
        const velocity = (0.12 + rand() * 0.24) * depth
        return {
          x: rand() * width,
          y: rand() * height,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          radius: (1.0 + rand() * 1.45) * (0.65 + depth * 0.55),
          color: NODE_COLORS[idx % NODE_COLORS.length],
          phase: rand() * Math.PI * 2,
          speed: (0.01 + rand() * 0.016) * (0.7 + depth * 0.4),
          depth,
          baseAlpha: depth === 0.35 ? 0.38 : depth === 0.65 ? 0.62 : 0.88,
        }
      })
      pulses = []
    }

    const drawFrame = (time: number) => {
      context.clearRect(0, 0, width, height)
      const isCompact = width < 768
      const linkDist = isCompact ? 112 : 162
      const pointerDist = 210
      const activeAccent = accentRef.current || SCREEN.brand
      const pulseSprite = spriteMap.get(activeAccent) ?? spriteMap.get(SCREEN.brand)

      if (!isCompact) {
        parallax.x += (parallax.targetX - parallax.x) * 0.06
        parallax.y += (parallax.targetY - parallax.y) * 0.06
      } else {
        parallax.x = 0
        parallax.y = 0
      }

      // 更新节点位置与温和边界回绕
      for (const node of nodes) {
        node.x += node.vx
        node.y += node.vy
        node.phase += node.speed
        if (node.x < -24) node.x = width + 24
        else if (node.x > width + 24) node.x = -24
        if (node.y < -24) node.y = height + 24
        else if (node.y > height + 24) node.y = -24

        if (!isCompact && pointer.active && node.depth >= 0.65) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distSq = dx * dx + dy * dy
          if (distSq > 400 && distSq < pointerDist * pointerDist) {
            const dist = Math.sqrt(distSq)
            const pull = (1 - dist / pointerDist) * 0.014 * node.depth
            node.x += (dx / dist) * pull * 8
            node.y += (dy / dist) * pull * 8
          }
        }
      }

      // 预计算视差偏移坐标，避免重复计算
      const drawCoords = nodes.map((node) => ({
        x: node.x + parallax.x * node.depth,
        y: node.y + parallax.y * node.depth,
      }))

      // 绘制邻近节点的星轨连线，并筛选候选光包链路
      const activePairs: Array<[number, number]> = []
      context.lineWidth = 1
      for (let i = 0; i < nodes.length; i += 1) {
        const a = drawCoords[i]
        const depthA = nodes[i].depth
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = drawCoords[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const distSq = dx * dx + dy * dy
          if (distSq < linkDist * linkDist) {
            const dist = Math.sqrt(distSq)
            const ratio = 1 - dist / linkDist
            const depthWeight = (depthA + nodes[j].depth) * 0.5
            context.strokeStyle = hexToRgba(SCREEN.brand, ratio * 0.16 * depthWeight)
            context.beginPath()
            context.moveTo(a.x, a.y)
            context.lineTo(b.x, b.y)
            context.stroke()
            if (ratio > 0.32 && depthWeight >= 0.6 && activePairs.length < 28) {
              activePairs.push([i, j])
            }
          }
        }
      }

      // 桌面端鼠标磁吸能量连线
      if (!isCompact && pointer.active) {
        for (let i = 0; i < nodes.length; i += 1) {
          if (nodes[i].depth < 0.65) continue
          const pt = drawCoords[i]
          const dx = pointer.x - pt.x
          const dy = pointer.y - pt.y
          const distSq = dx * dx + dy * dy
          if (distSq < pointerDist * pointerDist) {
            const dist = Math.sqrt(distSq)
            const ratio = 1 - dist / pointerDist
            context.strokeStyle = hexToRgba(activeAccent, ratio * 0.34)
            context.lineWidth = 1.15
            context.beginPath()
            context.moveTo(pt.x, pt.y)
            context.lineTo(pointer.x, pointer.y)
            context.stroke()
          }
        }
      }

      // 沿活跃链路传输的数据光包（复用预缓存精灵，零逐帧 Gradient 分配）
      if (activePairs.length > 0 && pulseSprite) {
        const targetPulses = isCompact ? 3 : 9
        if (pulses.length < targetPulses && Math.floor(time / 120) % 2 === 0) {
          const pair = activePairs[Math.floor((time * 0.07 + pulses.length * 7) % activePairs.length)]
          if (pair) {
            pulses.push({
              fromIdx: pair[0],
              toIdx: pair[1],
              progress: 0,
              step: 0.011 + (pulses.length % 3) * 0.004,
            })
          }
        }
        for (let i = pulses.length - 1; i >= 0; i -= 1) {
          const p = pulses[i]
          p.progress += p.step
          const a = drawCoords[p.fromIdx]
          const b = drawCoords[p.toIdx]
          if (!a || !b || p.progress >= 1) {
            pulses.splice(i, 1)
            continue
          }
          const px = a.x + (b.x - a.x) * p.progress
          const py = a.y + (b.y - a.y) * p.progress
          context.globalAlpha = 0.9
          context.drawImage(pulseSprite, px - 10, py - 10, 20, 20)
        }
        context.globalAlpha = 1
      }

      // 使用预缓存发光精灵绘制三层景深星轨节点
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        const pt = drawCoords[i]
        const sprite = spriteMap.get(node.color)
        if (!sprite) continue
        const twinkle = 0.56 + 0.44 * Math.sin(node.phase)
        const size = node.radius * 8.4
        context.globalAlpha = node.baseAlpha * twinkle
        context.drawImage(sprite, pt.x - size / 2, pt.y - size / 2, size, size)
      }
      context.globalAlpha = 1
    }

    const tick = (time: number) => {
      if (!running) return
      if (document.visibilityState !== 'hidden') {
        drawFrame(time)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const handlePointerMove = (event: MouseEvent) => {
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.active = true
      if (width >= 768) {
        const nx = (event.clientX / Math.max(width, 1) - 0.5) * 2
        const ny = (event.clientY / Math.max(height, 1) - 0.5) * 2
        parallax.targetX = -nx * 14
        parallax.targetY = -ny * 14
      }
    }
    const handlePointerLeave = () => {
      pointer.active = false
      parallax.targetX = 0
      parallax.targetY = 0
    }
    const handleResize = () => {
      initScene()
    }

    initScene()
    rafId = window.requestAnimationFrame(tick)

    window.addEventListener('resize', handleResize)
    window.addEventListener('mousemove', handlePointerMove, { passive: true })
    window.addEventListener('mouseleave', handlePointerLeave)

    return () => {
      running = false
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('mousemove', handlePointerMove)
      window.removeEventListener('mouseleave', handlePointerLeave)
    }
  }, [])

  return <canvas ref={canvasRef} className="login-starfield" aria-hidden="true" />
}
