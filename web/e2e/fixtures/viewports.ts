export interface ViewportSpec {
  id: string
  width: number
  height: number
  isMobile: boolean
}

export const VIEWPORTS: readonly ViewportSpec[] = [
  { id: 'xs-320', width: 320, height: 568, isMobile: true },
  { id: 'mobile-375', width: 375, height: 812, isMobile: true },
  { id: 'phablet-480', width: 480, height: 854, isMobile: true },
  { id: 'tablet-768', width: 768, height: 1024, isMobile: true },
  { id: 'tablet-1024', width: 1024, height: 768, isMobile: false },
  { id: 'laptop-1280', width: 1280, height: 720, isMobile: false },
  { id: 'desktop-1920', width: 1920, height: 1080, isMobile: false },
] as const
