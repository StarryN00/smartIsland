'use client'
import { startTransition, useActionState, useEffect, useState } from 'react'
import { changePassword, deleteAccount, type FormState, login, register, removeKid, restoreKid, saveKid, unlock } from '@/app/account-actions'
import { Avatar, AVATAR_NAMES } from './Avatar'

type Action = (s: FormState, f: FormData) => Promise<FormState>
/** React 提交后会清空表单，用 onSubmit 自己提交，出错时填过的内容还在 */
function useForm(action: Action) {
  const [state, run, busy] = useActionState(action, {})
  return { state, busy, onSubmit: (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)) } }
}
const Err = ({ state }: { state: FormState }) => state.error ? <p className="error" role="alert">{state.error}</p> : null
const Password = ({ label, name = 'password', fresh = false }: { label: string; name?: string; fresh?: boolean }) =>
  <label>{label}<input type="password" name={name} required minLength={fresh ? 8 : undefined} maxLength={72} autoComplete={fresh ? 'new-password' : 'current-password'} />{fresh && <small>至少 8 个字符</small>}</label>
const Login = () => <label>邮箱或手机号<input name="login" required maxLength={100} autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>

export function RegisterForm({ invite }: { invite: boolean }) {
  const f = useForm(register)
  return <form className="form" onSubmit={f.onSubmit}>
    <Login /><Password label="设一个密码" fresh />
    {invite && <label>邀请码<input name="invite" required maxLength={64} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>}
    <label className="check"><input type="checkbox" name="consent" required /><span>我是孩子的家长，同意保存孩子的昵称、年级、练习记录和书法作业照片。开启 AI 批改后，交作业时照片会发给 AI 服务。</span></label>
    <a className="quiet" href="/privacy" target="_blank">看隐私说明</a>
    <Err state={f.state} /><button className="btn yellow" disabled={f.busy}>{f.busy ? '正在注册…' : '注册，马上开始'}</button>
  </form>
}
export function LoginForm() {
  const f = useForm(login)
  return <form className="form" onSubmit={f.onSubmit}><Login /><Password label="密码" /><Err state={f.state} />
    <button className="btn yellow" disabled={f.busy}>{f.busy ? '正在登录…' : '登录'}</button></form>
}
/** next 可能是别的应用的页面（如书法的设置），所以整页跳转 */
export function UnlockForm({ login: name, next }: { login: string; next: string }) {
  const f = useForm(unlock)
  useEffect(() => { if (f.state.ok) location.replace(next) }, [f.state, next])
  return <form className="form" onSubmit={f.onSubmit}>
    <input type="text" name="username" value={name} readOnly hidden autoComplete="username" />
    <Password label={`${name} 的密码`} /><Err state={f.state} /><button className="btn yellow" disabled={f.busy}>进入</button></form>
}
export function PasswordForm() {
  const f = useForm(changePassword)
  return <form className="form" onSubmit={f.onSubmit}><Password label="现在的密码" name="old" /><Password label="新密码" fresh /><Err state={f.state} />
    {f.state.ok && <p role="status">{f.state.ok}</p>}<button className="btn" disabled={f.busy}>改密码</button></form>
}
export function DeleteAccountForm({ days }: { days: number }) {
  const f = useForm(deleteAccount)
  return <form className="form" onSubmit={f.onSubmit}>
    <p>所有孩子的进度、星星、书法作业和照片都会删除，所有设备马上退出。{days} 天内可以找管理员恢复，之后就找不回来了。需要留底的话，请先下载数据。</p>
    <Password label="输入密码确认" /><Err state={f.state} /><button className="btn danger" disabled={f.busy}>{f.busy ? '正在删除…' : '删除账户'}</button></form>
}
/** 点一下就执行的按钮。ask 是执行前要确认的话 */
function Act({ run, ask, children }: { run: () => Promise<FormState>; ask?: string; children: React.ReactNode }) {
  const [state, go, busy] = useActionState(run, {})
  return <><button type="button" className="btn small plain" disabled={busy} onClick={() => { if (!ask || confirm(ask)) startTransition(go) }}>{children}</button><Err state={state} /></>
}
export const DeleteKid = ({ id, name, days }: { id: number; name: string; days: number }) => <div className="act">
  <Act run={() => removeKid(id)} ask={`删除${name}吗？进度、星星、书法作业和照片都会一起删除。${days} 天内可以在家长中心恢复。`}>删除{name}</Act></div>
export const RestoreKid = ({ id, name, left }: { id: number; name: string; left: number }) => <div className="act row">
  <span><b>{name}</b> 已删除，还有 {left} 天彻底清除</span><Act run={() => restoreKid(id)}>恢复</Act></div>
const GRADES = ['一', '二', '三', '四', '五', '六']
export function KidForm({ kid }: { kid?: { id: number; nickname: string; avatar: string; grade: number | null } }) {
  const f = useForm(saveKid.bind(null, kid?.id ?? null))
  const [pic, setPic] = useState(kid?.avatar ?? 'sun')
  return <form className="form" onSubmit={f.onSubmit}>
    <label>昵称<input name="nickname" defaultValue={kid?.nickname} required maxLength={8} autoComplete="off" /><small>最多 8 个字，不用填真名</small></label>
    <fieldset><legend>头像</legend><div className="pick">{AVATAR_NAMES.map(a => <label key={a.id}>
      <input type="radio" name="avatar" value={a.id} checked={pic === a.id} onChange={() => setPic(a.id)} aria-label={a.name} /><Avatar id={a.id} /></label>)}</div></fieldset>
    <label>年级<select name="grade" defaultValue={kid?.grade ?? ''}><option value="">先不填</option>{GRADES.map((g, i) => <option key={g} value={i + 1}>{g}年级</option>)}</select></label>
    <Err state={f.state} /><button className="btn" disabled={f.busy}>{kid ? '保存' : '添加'}</button>
  </form>
}
