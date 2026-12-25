import { Button, Form, Input, Space } from 'antd'
import { LockOutlined, MobileOutlined, UserOutlined } from '@ant-design/icons'
import { pwdLogin, smsLogin } from '../../api/auth'
import { resetVisitSessionId } from '../../hooks/useActivityTracker'
import { messageOf } from '../../utils/format'

interface Props {
  tab: 'pwd' | 'sms'
  appTypeId: number
  submitting: boolean
  setSubmitting: (v: boolean) => void
  countdown: number
  handleSendCode: (phone?: string) => Promise<void>
  onError: (msg: string | null) => void
  onSuccess: () => void
}

export default function PasswordLoginForm({
  tab,
  appTypeId,
  submitting,
  setSubmitting,
  countdown,
  handleSendCode,
  onError,
  onSuccess,
}: Props) {
  const [pwdForm] = Form.useForm<{ username: string; password: string }>()
  const [smsForm] = Form.useForm<{ username: string; code: string }>()

  const handlePwdSubmit = async (values: { username: string; password: string }) => {
    setSubmitting(true)
    onError(null)
    try {
      await pwdLogin({ ...values, appTypeId })
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      onError(messageOf(err) || '登录失败，请检查账号或密码')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSmsSubmit = async (values: { username: string; code: string }) => {
    setSubmitting(true)
    onError(null)
    try {
      await smsLogin({ ...values, appTypeId })
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      onError(messageOf(err) || '验证码登录失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (tab === 'pwd') {
    return (
      <Form form={pwdForm} layout="vertical" onFinish={handlePwdSubmit}>
        <Form.Item
          name="username"
          label="账号 / 手机号"
          rules={[{ required: true, message: '请输入账号或手机号' }]}
        >
          <Input
            prefix={<UserOutlined />}
            placeholder="请输入账号或手机号"
            size="large"
            autoComplete="username"
          />
        </Form.Item>
        <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
          <Input.Password
            prefix={<LockOutlined />}
            placeholder="请输入密码"
            size="large"
            autoComplete="current-password"
          />
        </Form.Item>
        <Button
          type="primary"
          htmlType="submit"
          block
          size="large"
          loading={submitting}
          className="login-submit-btn"
        >
          登录
        </Button>
      </Form>
    )
  }

  return (
    <Form form={smsForm} layout="vertical" onFinish={handleSmsSubmit}>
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
          placeholder="请输入已开通的手机号"
          size="large"
          autoComplete="tel"
        />
      </Form.Item>
      <Form.Item name="code" label="短信验证码" rules={[{ required: true, message: '请输入短信验证码' }]}>
        <Space.Compact style={{ width: '100%' }}>
          <Input placeholder="请输入6位验证码" size="large" autoComplete="one-time-code" />
          <Button
            size="large"
            className="login-sms-btn"
            disabled={countdown > 0}
            onClick={() => void handleSendCode(smsForm.getFieldValue('username'))}
          >
            {countdown > 0 ? `${countdown}s` : '获取验证码'}
          </Button>
        </Space.Compact>
      </Form.Item>
      <Button
        type="primary"
        htmlType="submit"
        block
        size="large"
        loading={submitting}
        className="login-submit-btn"
      >
        验证码登录
      </Button>
    </Form>
  )
}
