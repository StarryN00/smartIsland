import { BACKUP_DAYS, KEEP_DAYS } from '@island/platform/auth'
import { TRIAL_DAYS } from '@island/platform/guest'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Back } from '@/components/Art'

export const metadata: Metadata = { title: '隐私说明 · 聪明岛' }
export const dynamic = 'force-dynamic' // 联系方式由环境变量决定

// 改了收集、保存或发送数据的方式，要同步改这里
export default function Privacy() {
  const contact = process.env.CONTACT?.trim()
  return <main className="parent">
    <header className="bar"><Link className="round" href="/" aria-label="回首页"><Back /></Link><h1 className="logo">隐私说明</h1></header>
    <section className="sheet prose">
      <p>写给家长。聪明岛没有广告，不用统计或跟踪工具，也不出售数据。</p>
      <h2>会保存什么</h2>
      <ul>
        <li><b>账户</b>：你的邮箱或手机号，和加密后的密码。没有人能看到密码原文。</li>
        <li><b>孩子</b>：昵称、预设头像、年级。不需要真名、生日和学校，请不要填。</li>
        <li><b>练习记录</b>：星星、每天的练习时间、闯关进度、选的伙伴。</li>
        <li><b>书法</b>：作业、上传的照片、批改结果、你改过的分数和原因。照片里如果有姓名、学校或人脸，也会一起保存，拍的时候请避开。</li>
        <li><b>登录安全</b>：登录、注册和输入密码时，会记下账号和 IP 地址，用来挡住反复试密码的人，保留一两天。</li>
      </ul>
      <h2>存在哪里</h2>
      <p>存在运行这个网站的服务器上，管理服务器的人能接触到这些数据。</p>
      <p>没登录就试玩的，进度只在你的浏览器里，不会传到服务器。试玩期是 {TRIAL_DAYS} 天。</p>
      <h2>会发给谁</h2>
      <p>只有一种情况会发给别人：网站开启了书法的 AI 批改。这时作业照片、孩子的年级、要练的字，以及你最近改分的记录，会发给网站设置的 AI 服务，由它按自己的规则处理。昵称、账号不会主动发送。没有开启时，由家长自己批改，什么都不发。</p>
      <h2>怎么导出和删除</h2>
      <ul>
        <li>在<Link href="/parent">家长中心</Link>可以下载数据，也可以删除孩子或整个账户。</li>
        <li>删除后马上看不到了，{KEEP_DAYS} 天内还能恢复。满 {KEEP_DAYS} 天后，从数据库里彻底清除，照片也会删掉。</li>
        <li>自动备份保留 {BACKUP_DAYS} 天左右，所以备份里的会再晚几天消失。</li>
        <li>已经发给 AI 服务的照片，我们收不回来，要看那家服务的规则。</li>
      </ul>
      <h2>Cookie 和浏览器存储</h2>
      <p>只用来记住登录和试玩的开始时间，以及暂存还没发出去的进度。</p>
      <h2>联系</h2>
      <p>{contact ? `有问题请联系：${contact}` : '有问题请联系给你邀请码的人，也就是网站的管理员。'}</p>
    </section>
  </main>
}
