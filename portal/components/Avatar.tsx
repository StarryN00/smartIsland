// 预设头像，不收孩子的照片。编号和 packages/platform/auth.ts 的 AVATARS 一致
const PIC: Record<string, { name: string; bg: string; art: React.ReactNode }> = {
  sun: { name: '太阳', bg: '#BFE2F7', art: <><circle cx="24" cy="24" r="9" fill="#FFC83D" /><path d="M24 7v4M24 37v4M7 24h4M37 24h4M12 12l3 3M33 33l3 3M36 12l-3 3M15 33l-3 3" /></> },
  moon: { name: '月亮', bg: '#D9CFF5', art: <><path d="M29 9a16 16 0 1 0 10 24A14 14 0 0 1 29 9z" fill="#FFE98A" /><path d="M37 12v4M35 14h4" /></> },
  cloud: { name: '云朵', bg: '#CDEBC4', art: <path d="M14 34a7 7 0 0 1 0-14 10 10 0 0 1 19-2 8 8 0 0 1 1 16z" fill="#fff" /> },
  tree: { name: '小树', bg: '#FFF1BF', art: <><path d="M24 28v13" /><path d="M24 7c8 0 13 6 13 12s-6 10-13 10-13-4-13-10S16 7 24 7z" fill="#6CBF5A" /></> },
  fish: { name: '小鱼', bg: '#BFE2F7', art: <><path d="M7 24c5-9 19-11 26 0-7 11-21 9-26 0z" fill="#F2604A" /><path d="M33 24l8-7v14z" fill="#F2604A" /><circle cx="15" cy="22" r="1.5" fill="#2D2A3E" /></> },
  boat: { name: '小船', bg: '#FBD3CB', art: <><path d="M9 31h30l-5 9H14z" fill="#4FA8E0" /><path d="M23 7v24M23 9l13 17H23z" fill="#fff" /></> },
}
export const AVATAR_NAMES = Object.entries(PIC).map(([id, p]) => ({ id, name: p.name }))
export function Avatar({ id }: { id: string }) {
  const p = PIC[id] ?? PIC.sun
  return <span className="avatar" style={{ background: p.bg }} aria-hidden="true"><svg viewBox="0 0 48 48" className="doodle wob">{p.art}</svg></span>
}
