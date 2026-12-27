import Link from 'next/link'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/Forms'
import { getSession } from '@/lib/auth'

export default async function Page() {
  if (await getSession()) redirect('/')
  return <main className="door"><section className="phone">
    <h1>登录</h1>
    <LoginForm />
    <Link className="quiet" href="/register">还没有账号，去注册</Link>
    <p className="cap">忘记密码请联系管理员。</p>
  </section></main>
}
