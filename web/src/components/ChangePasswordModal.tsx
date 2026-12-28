import { useState } from 'react'
import { Alert, Button, Form, Input, Modal, message } from 'antd'
import { changeMyPassword, type AuthUserVO } from '../api/auth'
import { messageOf } from '../utils/format'

interface ChangePasswordModalProps {
  open: boolean
  forced?: boolean
  onClose: () => void
  onSuccess: (updatedUser: AuthUserVO) => void
  onLogout?: () => void
}

/** 当前登录用户修改密码弹窗（forced=true 时不可关闭，提供退出登录逃生出口） */
export default function ChangePasswordModal({
  open,
  forced = false,
  onClose,
  onSuccess,
  onLogout,
}: ChangePasswordModalProps) {
  const [form] = Form.useForm<{ oldPassword: string; newPassword: string; confirmPassword: string }>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (values: {
    oldPassword: string
    newPassword: string
    confirmPassword: string
  }) => {
    setSubmitting(true)
    setError(null)
    try {
      const updated = await changeMyPassword({
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      })
      message.success('密码修改成功')
      form.resetFields()
      onSuccess(updated)
    } catch (err) {
      setError(messageOf(err) || '密码修改失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={forced ? '首次登录请修改初始密码' : '修改密码'}
      closable={!forced}
      maskClosable={!forced}
      keyboard={!forced}
      onCancel={() => {
        if (!forced) {
          form.resetFields()
          setError(null)
          onClose()
        }
      }}
      footer={[
        forced && onLogout ? (
          <Button
            key="logout"
            danger
            onClick={() => {
              form.resetFields()
              setError(null)
              onLogout()
            }}
          >
            退出登录
          </Button>
        ) : !forced ? (
          <Button
            key="cancel"
            onClick={() => {
              form.resetFields()
              setError(null)
              onClose()
            }}
          >
            取消
          </Button>
        ) : null,
        <Button key="submit" type="primary" loading={submitting} onClick={() => form.submit()}>
          确认修改
        </Button>,
      ]}
    >
      {forced && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message="当前账号使用的是初始/临时密码，为保障数据安全请先修改密码后再进入系统。"
        />
      )}
      {error && (
        <Alert
          type="error"
          showIcon
          closable
          style={{ marginBottom: 14 }}
          message={error}
          onClose={() => setError(null)}
        />
      )}
      <Form form={form} layout="vertical" onFinish={(v) => void handleSubmit(v)}>
        <Form.Item
          name="oldPassword"
          label="当前密码"
          rules={[{ required: true, message: '请输入当前密码' }]}
        >
          <Input.Password placeholder="请输入当前密码" autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="新密码"
          dependencies={['oldPassword']}
          rules={[
            { required: true, message: '请输入新密码' },
            { min: 8, max: 64, message: '密码长度须为 8~64 位' },
            { pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, message: '密码须同时包含字母和数字' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('oldPassword') !== value) return Promise.resolve()
                return Promise.reject(new Error('新密码不能与当前密码相同'))
              },
            }),
          ]}
        >
          <Input.Password placeholder="8~64 位，须包含字母和数字" autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="确认新密码"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
                return Promise.reject(new Error('两次输入的新密码不一致'))
              },
            }),
          ]}
        >
          <Input.Password placeholder="请再次输入新密码" autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
