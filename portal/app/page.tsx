// 骨架页：阶段 1 换成按科目分区的首页。跨应用的链接用 <a>，不能用 <Link>
export default function Home() {
  return <main>
    <h1>聪明岛</h1>
    <a className="place" href="/play/calligraphy"><b>墨香书院</b><span>语文 · 硬笔书法</span></a>
  </main>
}
