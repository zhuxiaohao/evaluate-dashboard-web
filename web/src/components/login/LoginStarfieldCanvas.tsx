import { useEffect, useRef } from 'react'
import { SCREEN, hexToRgba } from '../../constants/theme'

interface LoginStarfieldCanvasProps {
  /** 当前激活模块的强调色，用于驱动数据光包与指针磁吸连线的高亮色相 */
  accentHex: string
}

interface StarNode {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  phase: number
  speed: number
}

interface SignalPulse {
  fromIdx: number
  toIdx: number
  progress: number
  step: number
}

/** 节点基础色池：严格复用深色大屏设计令牌 */
const NODE_COLORS = [SCREEN.brand, SCREEN.cyan, SCREEN.green, SCREEN.purple, SCREEN.orange] as const

/** 生成稳定的伪随机序列，避免每次重绘产生无序抖动 */
function createSeededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/** 深空数据星轨画布：响应鼠标磁吸连线与模块色相光包流动，支持减弱动效与离屏休眠 */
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

    const reducedMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = window.innerWidth || 1440
    let height = window.innerHeight || 900
    let rafId = 0
    let running = true
    const pointer = { x: -9999, y: -9999, active: false }
    let nodes: StarNode[] = []
    let pulses: SignalPulse[] = []

    const initScene = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth || 1440
      height = window.innerHeight || 900
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)

      const count = width < 768 ? 24 : width < 1200 ? 40 : 56
      const rand = createSeededRandom(20261222)
      nodes = Array.from({ length: count }, (_, idx) => {
        const angle = rand() * Math.PI * 2
        const velocity = 0.14 + rand() * 0.28
        return {
          x: rand() * width,
          y: rand() * height,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          radius: 1.3 + rand() * 1.9,
          color: NODE_COLORS[idx % NODE_COLORS.length],
          phase: rand() * Math.PI * 2,
          speed: 0.012 + rand() * 0.018,
        }
      })
      pulses = []
    }

    const drawFrame = (time: number) => {
      context.clearRect(0, 0, width, height)
      const linkDist = width < 768 ? 118 : 162
      const pointerDist = 210
      const activeAccent = accentRef.current || SCREEN.brand

      // 更新节点位置与温和边界回绕
      if (!reducedMotion) {
        for (const node of nodes) {
          node.x += node.vx
          node.y += node.vy
          node.phase += node.speed
          if (node.x < -24) node.x = width + 24
          else if (node.x > width + 24) node.x = -24
          if (node.y < -24) node.y = height + 24
          else if (node.y > height + 24) node.y = -24

          if (pointer.active) {
            const dx = pointer.x - node.x
            const dy = pointer.y - node.y
            const distSq = dx * dx + dy * dy
            if (distSq > 400 && distSq < pointerDist * pointerDist) {
              const dist = Math.sqrt(distSq)
              const pull = (1 - dist / pointerDist) * 0.016
              node.x += (dx / dist) * pull * 8
              node.y += (dy / dist) * pull * 8
            }
          }
        }
      }

      // 绘制邻近节点的星轨连线，并筛选候选光包链路
      const activePairs: Array<[number, number]> = []
      context.lineWidth = 1
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const distSq = dx * dx + dy * dy
          if (distSq < linkDist * linkDist) {
            const dist = Math.sqrt(distSq)
            const ratio = 1 - dist / linkDist
            context.strokeStyle = hexToRgba(SCREEN.brand, ratio * 0.16)
            context.beginPath()
            context.moveTo(a.x, a.y)
            context.lineTo(b.x, b.y)
            context.stroke()
            if (ratio > 0.32 && activePairs.length < 28) {
              activePairs.push([i, j])
            }
          }
        }
      }

      // 鼠标磁吸能量连线
      if (pointer.active) {
        for (const node of nodes) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distSq = dx * dx + dy * dy
          if (distSq < pointerDist * pointerDist) {
            const dist = Math.sqrt(distSq)
            const ratio = 1 - dist / pointerDist
            context.strokeStyle = hexToRgba(activeAccent, ratio * 0.34)
            context.lineWidth = 1.15
            context.beginPath()
            context.moveTo(node.x, node.y)
            context.lineTo(pointer.x, pointer.y)
            context.stroke()
          }
        }
      }

      // 沿活跃链路传输的数据光包
      if (!reducedMotion && activePairs.length > 0) {
        const targetPulses = width < 768 ? 4 : 9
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
          const a = nodes[p.fromIdx]
          const b = nodes[p.toIdx]
          if (!a || !b || p.progress >= 1) {
            pulses.splice(i, 1)
            continue
          }
          const px = a.x + (b.x - a.x) * p.progress
          const py = a.y + (b.y - a.y) * p.progress
          const glow = context.createRadialGradient(px, py, 0, px, py, 10)
          glow.addColorStop(0, hexToRgba(activeAccent, 0.9))
          glow.addColorStop(1, hexToRgba(activeAccent, 0))
          context.fillStyle = glow
          context.beginPath()
          context.arc(px, py, 10, 0, Math.PI * 2)
          context.fill()
        }
      }

      // 绘制星轨节点与微光晕
      for (const node of nodes) {
        const pulse = reducedMotion ? 0.72 : 0.48 + 0.42 * Math.sin(node.phase)
        const halo = context.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.radius * 4.2)
        halo.addColorStop(0, hexToRgba(node.color, 0.34 * pulse))
        halo.addColorStop(1, hexToRgba(node.color, 0))
        context.fillStyle = halo
        context.beginPath()
        context.arc(node.x, node.y, node.radius * 4.2, 0, Math.PI * 2)
        context.fill()

        context.fillStyle = hexToRgba(node.color, 0.88)
        context.beginPath()
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2)
        context.fill()
      }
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
    }
    const handlePointerLeave = () => {
      pointer.active = false
    }
    const handleResize = () => {
      initScene()
      if (reducedMotion) drawFrame(0)
    }

    initScene()
    if (reducedMotion) {
      drawFrame(0)
    } else {
      rafId = window.requestAnimationFrame(tick)
    }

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
