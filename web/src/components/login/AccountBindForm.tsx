import { useState } from 'react'
import { Alert, Button, Form, Input, Segmented, Space } from 'antd'
import { LockOutlined, MobileOutlined } from '@ant-design/icons'
import { wxTicketBind } from '../../api/auth'
import { resetVisitSessionId } from '../../hooks/useActivityTracker'
import { messageOf } from '../../utils/format'
import { clearWxTargetPortal } from './helpers'

interface Props {
  ticket: string
  appTypeId: number
  submitting: boolean
  setSubmitting: (v: boolean) => void
  countdown: number
  handleSendCode: (phone?: string) => Promise<void>
  onError: (msg: string | null) => void
  onSuccess: () => void
  onCancel: () => void
}

export default function AccountBindForm({
  ticket,
  appTypeId,
  submitting,
  setSubmitting,
  countdown,
  handleSendCode,
  onError,
  onSuccess,
  onCancel,
}: Props) {
  const [bindMode, setBindMode] = useState<'pwd' | 'sms'>('pwd')
  const [bindForm] = Form.useForm<{ username: string; password?: string; code?: string }>()

  const handleBindSubmit = async (values: { username: string; password?: string; code?: string }) => {
    setSubmitting(true)
    onError(null)
    try {
      await wxTicketBind({
        ticket,
        username: values.username,
        password: bindMode === 'pwd' ? values.password : undefined,
        code: bindMode === 'sms' ? values.code : undefined,
        appTypeId,
      })
      clearWxTargetPortal()
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      onError(messageOf(err) || '微信绑定失败，请核对手机号与凭证')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-bind-box">
      <Alert
        type="info"
        showIcon
        message="首次扫码请绑定已有手机号账号"
        description="绑定成功后下次即可直接微信扫码登录"
      />
      <Segmented
        block
        className="login-segmented"
        value={bindMode}
        onChange={(v) => setBindMode(v as 'pwd' | 'sms')}
        options={[
          { label: '密码验证绑定', value: 'pwd' },
          { label: '短信验证码绑定', value: 'sms' },
        ]}
      />
      <Form form={bindForm} layout="vertical" onFinish={handleBindSubmit}>
        <Form.Item
          name="username"
          label="手机号"
          rules={[
            { required: true, message: '请输入手机号' },
            { pattern: /^1\d{10}$/, message: '请输入正确的11位手机号' },
          ]}
        >
          <Input
            prefix={<MobileOutlined />}
            placeholder="请输入已开通账号的手机号"
            size="large"
            autoComplete="tel"
          />
        </Form.Item>
        {bindMode === 'pwd' ? (
          <Form.Item name="password" label="登录密码" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="请输入账号密码"
              size="large"
              autoComplete="current-password"
            />
          </Form.Item>
        ) : (
          <Form.Item name="code" label="短信验证码" rules={[{ required: true, message: '请输入验证码' }]}>
            <Space.Compact style={{ width: '100%' }}>
              <Input placeholder="6 位验证码" size="large" autoComplete="one-time-code" />
              <Button
                size="large"
                className="login-sms-btn"
                disabled={countdown > 0}
                onClick={() => void handleSendCode(bindForm.getFieldValue('username'))}
              >
                {countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
              </Button>
            </Space.Compact>
          </Form.Item>
        )}
        <div className="login-bind-actions">
          <Button onClick={onCancel}>返回扫码</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={submitting}
            size="large"
            className="login-submit-btn"
          >
            确认绑定并登录
          </Button>
        </div>
      </Form>
    </div>
  )
}
