import { useEffect } from 'react'

/** 管理园所运营简报打印态类名，组件卸载或关闭时自动清理 */
export function useOrganBriefPrint(briefOpen: boolean): void {
  useEffect(() => {
    document.documentElement.classList.toggle('printing-brief', briefOpen)
    return () => document.documentElement.classList.remove('printing-brief')
  }, [briefOpen])
}
