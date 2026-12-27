// 手绘小图。线条的抖动来自布局里的 #wob 滤镜
export const Wobble = () => <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="wob">
  <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="3.5" /></filter></svg>

export const Logo = () => <svg viewBox="0 0 48 48" className="doodle wob" aria-hidden="true"><path d="M4 36c6-4 12 4 20 0s14 4 20 0" stroke="#4FA8E0" />
  <path d="M10 33c2-10 9-15 15-15s12 5 13 15" fill="#6CBF5A" /><path d="M25 18V7" /><path d="M25 7c5 0 8 2 9 5-4-1-6-1-9 1" fill="#F2604A" /></svg>
export const Star = () => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7-5.9-3.4-5.9 3.4 1.3-6.7L2.5 9.5l6.6-.8z" fill="#FFC83D" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" /></svg>
export const Back = () => <svg width="24" height="24" viewBox="0 0 24 24" className="doodle" aria-hidden="true"><path d="M14 5l-7 7 7 7" /></svg>
export const Sound = ({ on }: { on: boolean }) => <svg width="24" height="24" viewBox="0 0 24 24" className="doodle" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" />
  {on ? <path d="M17 9c1.5 2 1.5 4 0 6" /> : <path d="M17 9.5l5 5M22 9.5l-5 5" />}</svg>
export const Planet = () => <svg className="float doodle wob planet" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="17" /><ellipse cx="40" cy="40" rx="35" ry="10" transform="rotate(-20 40 40)" /><circle cx="12" cy="14" r="2" /><path d="M66 62l3 6M69 62l-3 6" /></svg>
export const Atom = () => <svg className="float doodle wob atom" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="5" fill="#2D2A3E" />{[0, 60, 120].map(a => <ellipse key={a} cx="40" cy="40" rx="32" ry="12" transform={`rotate(${a} 40 40)`} />)}</svg>

export const SubjectIcon = ({ id }: { id: string }) => <svg width="40" height="40" viewBox="0 0 40 40" className="doodle wob" aria-hidden="true">{id === 'math'
  ? <><path d="M6 32L32 6l4 4L10 36z" fill="#fff" /><path d="M12 26l3 3M17 21l3 3M22 16l3 3M27 11l3 3" /><path d="M6 8h10M11 3v10" /></>
  : <><path d="M6 9c5-2 10-2 14 1 4-3 9-3 14-1v22c-5-2-10-2-14 1-4-3-9-3-14-1z" fill="#fff" /><path d="M20 10v22" /></>}</svg>

const BOARD = '12343?1221434321'
export const ProjectArt = ({ id }: { id: string }) => <span className="art" aria-hidden="true">{id === 'sudoku'
  ? <span className="board">{[...BOARD].map((c, i) => <span key={i} className={c === '?' ? 'q' : ''}>{c}</span>)}</span>
  : id === 'calligraphy' ? <><span className="yong">永</span><span className="seal">每日<br />一练</span></> : null}</span>
