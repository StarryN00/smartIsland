import Link from 'next/link'

export const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${n} 颗星`}>
  {[1, 2, 3].map(i => <svg key={i} viewBox="0 0 24 24" className={i <= n ? 'on' : ''}><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.6 6.8-.8z" /></svg>)}
</span>

/** 不给 back 就是书法首页，左上角回聪明岛。门户是另一个应用，用 <a> */
export function Top({ back, label, children }: { back?: string; label?: string; children?: React.ReactNode }) {
  return <header className="top">{back ? <Link href={back}>← {label}</Link> : <a href="/">← 聪明岛</a>}<nav>{children}</nav></header>
}
