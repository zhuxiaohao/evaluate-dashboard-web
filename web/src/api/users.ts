import type { AuthUserVO, DashboardUserRole } from './auth'
import { ApiError, http, type RequestConfig } from './http'

interface ApiEnvelope<T> {
  code: number
  msg?: string
  data: T
}

export interface MenuCatalogItem {
  key: string
  label: string
  description: string
}

export interface MenuCatalogGroup {
  key: string
  title: string
  items: MenuCatalogItem[]
}

export interface MenuCatalogVO {
  groups: MenuCatalogGroup[]
  allMenuKeys: string[]
  roleDefaults: Record<DashboardUserRole, string[]>
}

export interface UserSummaryVO {
  totalCount: number
  enabledCount: number
  disabledCount: number
  adminCount: number
}

export interface UserStatsVO {
  total: number
  activeCount: number
  disabledCount: number
  adminCount: number
}

export interface UserListVO {
  rows: AuthUserVO[]
  total: number
  summary: UserSummaryVO
  stats?: UserStatsVO
}

export interface CreateUserPayload {
  username: string
  password: string
  displayName: string
  role: DashboardUserRole
  menuPermissions: string[]
  organId?: number | null
  gardenId?: number | null
  remark?: string
  mustChangePassword?: boolean
}

export interface UpdateUserPayload {
  username?: string
  displayName?: string
  role?: DashboardUserRole
  organId?: number | null
  gardenId?: number | null
  remark?: string
}

function unwrap<T>(payload: ApiEnvelope<T>): T {
  if (payload && typeof payload === 'object' && 'code' in payload) {
    if (payload.code !== 200) {
      throw new ApiError(payload.msg || '操作失败', payload.code)
    }
    return payload.data
  }
  return payload as T
}

/** 获取后端权威菜单目录与角色默认模板 */
export async function fetchMenuCatalog(config?: RequestConfig): Promise<MenuCatalogVO> {
  const { data } = await http.get<ApiEnvelope<MenuCatalogVO>>('/users/menuCatalog', {
    signal: config?.signal,
  })
  return unwrap(data)
}

/** 分页查询独立账号列表 */
export async function fetchUsers(
  params: { keyword?: string; role?: string; status?: number; pageNum?: number; pageSize?: number },
  config?: RequestConfig,
): Promise<UserListVO> {
  const { data } = await http.get<ApiEnvelope<UserListVO>>('/users', {
    params,
    signal: config?.signal,
  })
  return unwrap(data)
}

/** 开通新账号 */
export async function createUser(payload: CreateUserPayload): Promise<AuthUserVO> {
  const { data } = await http.post<ApiEnvelope<AuthUserVO>>('/users', payload)
  return unwrap(data)
}

/** 更新账号基础资料 */
export async function updateUser(userId: number, payload: UpdateUserPayload): Promise<AuthUserVO> {
  const { data } = await http.put<ApiEnvelope<AuthUserVO>>(`/users/${userId}`, payload)
  return unwrap(data)
}

/** 更新账号菜单权限 */
export async function updateUserPermissions(userId: number, menuPermissions: string[]): Promise<AuthUserVO> {
  const { data } = await http.put<ApiEnvelope<AuthUserVO>>(`/users/${userId}/permissions`, {
    menuPermissions,
  })
  return unwrap(data)
}

/** 启用或禁用账号 */
export async function updateUserStatus(userId: number, status: 0 | 1): Promise<AuthUserVO> {
  const { data } = await http.put<ApiEnvelope<AuthUserVO>>(`/users/${userId}/status`, { status })
  return unwrap(data)
}

/** 重置账号密码 */
export async function resetUserPassword(
  userId: number,
  newPassword: string,
  mustChangePassword = true,
): Promise<AuthUserVO> {
  const { data } = await http.post<ApiEnvelope<AuthUserVO>>(`/users/${userId}/resetPassword`, {
    newPassword,
    mustChangePassword,
  })
  return unwrap(data)
}

/** 删除账号 */
export async function deleteUser(userId: number): Promise<boolean> {
  const { data } = await http.delete<ApiEnvelope<boolean>>(`/users/${userId}`)
  return unwrap(data)
}
