import type { ReactNode } from 'react'
import { LoginStarfieldCanvas } from './LoginStarfieldCanvas'
import { LoginOrbitalShowcase, type OrbitalModuleItem } from './LoginOrbitalShowcase'

interface Props {
  portal: 'admin' | 'principal'
  modules: readonly OrbitalModuleItem[]
  activeIndex: number
  onSelectIndex: (idx: number) => void
  onHoverChange: (hovered: boolean) => void
  /** 右侧认证舱（login-dock-wrap），保持与原版一致的 login-stage 双栏 DOM 层级 */
  children: ReactNode
}

export default function BrandTelemetryPanel({
  portal,
  modules,
  activeIndex,
  onSelectIndex,
  onHoverChange,
  children,
}: Props) {
  const activeModule = modules[activeIndex] ?? modules[0]
  return (
    <>
      <div className="login-gateway__aurora" aria-hidden="true" />
      <div className="login-gateway__grid" aria-hidden="true" />
      <LoginStarfieldCanvas accentHex={activeModule.accentHex} />
      <div className="login-stage">
        <LoginOrbitalShowcase
          portal={portal}
          modules={modules}
          activeIndex={activeIndex}
          onSelectIndex={onSelectIndex}
          onHoverChange={onHoverChange}
        />
        {children}
      </div>
    </>
  )
}
