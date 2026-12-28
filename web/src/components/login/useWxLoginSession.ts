import { useCallback, useEffect, useRef, useState } from 'react'
import {
  exchangeWxQrCode,
  fetchWxQrStatus,
  fetchWxQrUrl,
  wxTicketLogin,
  type WxQrUrlVO,
} from '../../api/auth'
import { resetVisitSessionId } from '../../hooks/useActivityTracker'
import { messageOf } from '../../utils/format'
import {
  WX_LOGIN_MSG_TYPE,
  clearWxTargetPortal,
  isInsideIframe,
  setWxTargetPortal,
  type LoginTab,
  type WxCallbackMessage,
} from './helpers'

interface Options {
  portal: 'admin' | 'principal'
  appTypeId: number
  onSuccess: () => void
  onError: (msg: string | null) => void
}

export function useWxLoginSession({ portal, appTypeId, onSuccess, onError }: Options) {
  const [tab, setTab] = useState<LoginTab>('pwd')
  const [submitting, setSubmitting] = useState(false)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrData, setQrData] = useState<WxQrUrlVO | null>(null)
  const [qrStatusText, setQrStatusText] = useState('请使用微信扫一扫授权登录')
  const [pendingBindTicket, setPendingBindTicket] = useState<string | null>(null)
  const pollTimerRef = useRef<number | null>(null)
  const callbackHandledRef = useRef(false)
  const ticketConsumedRef = useRef(false)
  const pollErrorCountRef = useRef(0)

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const finishWxTicketLogin = useCallback(
    (ticket: string) => {
      if (ticketConsumedRef.current) return
      ticketConsumedRef.current = true
      stopPolling()
      setSubmitting(true)
      onError(null)
      setQrStatusText('已授权，正在进入看板…')
      void wxTicketLogin({ ticket, appTypeId })
        .then(() => {
          clearWxTargetPortal()
          resetVisitSessionId()
          onSuccess()
        })
        .catch((err) => {
          ticketConsumedRef.current = false
          const msg = messageOf(err) || '微信扫码登录失败，请重试'
          onError(msg)
          setQrStatusText(msg)
        })
        .finally(() => {
          setSubmitting(false)
        })
    },
    [appTypeId, onSuccess, onError, stopPolling],
  )

  // 接收 iframe 内回跳转发的微信授权结果，实现扫码确认后父页面秒级登录跳转
  useEffect(() => {
    const onMessage = (event: MessageEvent<WxCallbackMessage>) => {
      if (event.origin !== window.location.origin) return
      const payload = event.data
      if (!payload || payload.type !== WX_LOGIN_MSG_TYPE) return
      if (payload.status === 'NEED_BIND' && payload.ticket) {
        stopPolling()
        setPendingBindTicket(payload.ticket)
        setTab('wx')
        return
      }
      if (payload.status === 'AUTHORIZED' && payload.ticket) {
        finishWxTicketLogin(payload.ticket)
        return
      }
      if (payload.status === 'ERROR') {
        stopPolling()
        const msg = payload.message || '微信扫码登录失败，请重试'
        onError(msg)
        setQrStatusText(msg)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [finishWxTicketLogin, onError, stopPolling])

  useEffect(() => {
    const url = new URL(window.location.href)
    const ticket = url.searchParams.get('wxTicket')
    const status = url.searchParams.get('wxStatus')
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')

    if (ticket) {
      callbackHandledRef.current = true
      url.searchParams.delete('wxTicket')
      url.searchParams.delete('wxStatus')
      window.history.replaceState(null, '', url.toString())
      // 若回调落在 iframe 内，交由父页面统一消费 ticket 并完成顶层跳转，避免抢消费
      if (isInsideIframe()) {
        setTab('wx')
        setQrStatusText(status === 'NEED_BIND' ? '已识别微信账号，正在跳转绑定…' : '已授权，正在进入看板…')
        window.parent.postMessage(
          {
            type: WX_LOGIN_MSG_TYPE,
            status: status === 'NEED_BIND' ? 'NEED_BIND' : 'AUTHORIZED',
            ticket,
          } satisfies WxCallbackMessage,
          window.location.origin,
        )
        return
      }
      if (status === 'NEED_BIND') {
        setPendingBindTicket(ticket)
        setTab('wx')
        return
      }
      finishWxTicketLogin(ticket)
      return
    }

    if (code && state && state.startsWith('dash_')) {
      callbackHandledRef.current = true
      url.searchParams.delete('code')
      url.searchParams.delete('state')
      window.history.replaceState(null, '', url.toString())
      setTab('wx')
      setSubmitting(true)
      setQrStatusText('正在验证微信授权…')
      const inFrame = isInsideIframe()
      void exchangeWxQrCode(code, state)
        .then((res) => {
          if (inFrame) {
            setQrStatusText(res.status === 'AUTHORIZED' ? '已授权，正在进入看板…' : res.message || '授权完成')
            window.parent.postMessage(
              {
                type: WX_LOGIN_MSG_TYPE,
                status:
                  res.status === 'AUTHORIZED'
                    ? 'AUTHORIZED'
                    : res.status === 'NEED_BIND'
                      ? 'NEED_BIND'
                      : 'ERROR',
                ticket: res.ticket,
                message: res.message,
              } satisfies WxCallbackMessage,
              window.location.origin,
            )
            return
          }
          if (res.status === 'AUTHORIZED' && res.ticket) {
            finishWxTicketLogin(res.ticket)
            return
          }
          if (res.status === 'NEED_BIND' && res.ticket) {
            setPendingBindTicket(res.ticket)
            return
          }
          onError(res.message || '微信扫码登录失败，请重试')
          setQrStatusText(res.message || '微信扫码授权失败，请点击刷新二维码')
        })
        .catch((err) => {
          const msg = messageOf(err) || '微信扫码登录失败，请重试'
          if (inFrame) {
            window.parent.postMessage(
              { type: WX_LOGIN_MSG_TYPE, status: 'ERROR', message: msg } satisfies WxCallbackMessage,
              window.location.origin,
            )
          }
          onError(msg)
          setQrStatusText(msg)
        })
        .finally(() => {
          setSubmitting(false)
        })
    }
  }, [finishWxTicketLogin, onError])

  const loadQrCode = useCallback(
    async (signal?: AbortSignal) => {
      ticketConsumedRef.current = false
      pollErrorCountRef.current = 0
      setQrLoading(true)
      onError(null)
      setQrStatusText('正在生成微信扫码授权…')
      setWxTargetPortal(portal)
      try {
        const res = await fetchWxQrUrl(undefined, { signal })
        if (signal?.aborted) return
        setQrData(res)
        setQrStatusText('请使用微信扫描下方二维码')
      } catch (err) {
        if (signal?.aborted) return
        setQrData(null)
        onError(messageOf(err) || '微信二维码加载失败，点击重试；若持续异常请联系管理员')
      } finally {
        if (!signal?.aborted) setQrLoading(false)
      }
    },
    [portal, onError],
  )

  useEffect(() => {
    if (tab !== 'wx' || pendingBindTicket) {
      stopPolling()
      return
    }
    if (callbackHandledRef.current) {
      callbackHandledRef.current = false
      return
    }
    const controller = new AbortController()
    void loadQrCode(controller.signal)
    return () => {
      controller.abort()
      stopPolling()
    }
  }, [tab, pendingBindTicket, loadQrCode, stopPolling])

  useEffect(() => {
    if (tab !== 'wx' || !qrData?.state || pendingBindTicket) return
    stopPolling()
    const controller = new AbortController()
    pollTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void fetchWxQrStatus(qrData.state, { signal: controller.signal })
        .then((res) => {
          if (controller.signal.aborted) return
          pollErrorCountRef.current = 0
          if (res.status === 'AUTHORIZED' && res.ticket) {
            finishWxTicketLogin(res.ticket)
          } else if (res.status === 'NEED_BIND' && res.ticket) {
            stopPolling()
            setPendingBindTicket(res.ticket)
          } else if (res.status === 'EXPIRED' || res.status === 'ERROR') {
            stopPolling()
            setQrStatusText(res.message || '二维码已过期，请点击刷新')
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return
          pollErrorCountRef.current += 1
          if (pollErrorCountRef.current >= 3) {
            setQrStatusText('状态同步异常，请刷新二维码或新窗口打开')
          }
        })
    }, 2000)
    return () => {
      controller.abort()
      stopPolling()
    }
  }, [tab, qrData, pendingBindTicket, finishWxTicketLogin, stopPolling])

  return {
    tab,
    setTab,
    submitting,
    setSubmitting,
    qrLoading,
    qrData,
    qrStatusText,
    pendingBindTicket,
    setPendingBindTicket,
    loadQrCode,
  }
}
