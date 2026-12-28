import { useEffect } from 'react'
import { Button, Form, Input } from 'antd'
import { LockOutlined, UserOutlined } from '@ant-design/icons'
import { pwdLogin } from '../../api/auth'
import { resetVisitSessionId } from '../../hooks/useActivityTracker'
import { messageOf } from '../../utils/format'

const LAST_USERNAME_KEY = 'dashboard.auth.lastUsername'

interface Props {
  submitting: boolean
  setSubmitting: (v: boolean) => void
  onError: (msg: string | null) => void
  onSuccess: () => void
}

/** 独立账号密码登录表单（仅记忆上次账号名，绝不记忆密码） */
export default function PasswordLoginForm({ submitting, setSubmitting, onError, onSuccess }: Props) {
  const [form] = Form.useForm<{ username: string; password: string }>()

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAST_USERNAME_KEY)
      if (saved) form.setFieldsValue({ username: saved })
    } catch {
      // 忽略存储异常
    }
  }, [form])

  const handleSubmit = async (values: { username: string; password: string }) => {
    setSubmitting(true)
    onError(null)
    try {
      await pwdLogin({ username: values.username, password: values.password })
      try {
        window.localStorage.setItem(LAST_USERNAME_KEY, values.username.trim())
      } catch {
        // 忽略存储异常
      }
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      onError(messageOf(err) || '登录失败，请检查账号或密码')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Form form={form} layout="vertical" onFinish={(v) => void handleSubmit(v)}>
      <Form.Item name="username" label="账号" rules={[{ required: true, message: '请输入登录账号' }]}>
        <Input
          prefix={<UserOutlined />}
          placeholder="请输入平台分配的账号"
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
