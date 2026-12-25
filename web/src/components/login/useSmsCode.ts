import { useEffect, useState } from 'react'
import { sendSmsCode } from '../../api/auth'
import { messageOf } from '../../utils/format'

export function useSmsCode(onError: (msg: string | null) => void) {
  const [countdown, setCountdown] = useState(0)

  useEffect(() => {
    if (countdown <= 0) return
    const id = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000)
    return () => window.clearTimeout(id)
  }, [countdown])

  const handleSendCode = async (phone?: string) => {
    const target = (phone || '').trim()
    if (!target) {
      onError('请先输入手机号')
      return
    }
    if (!/^1\d{10}$/.test(target)) {
      onError('请输入正确的11位手机号')
      return
    }
    onError(null)
    try {
      await sendSmsCode(target)
      setCountdown(60)
    } catch (err) {
      onError(messageOf(err) || '发送验证码失败')
    }
  }

  return { countdown, handleSendCode }
}
