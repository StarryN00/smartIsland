// 科目和项目注册表。首页由它生成；加一个项目，在 PROJECTS 里加一行，再提供它的页面

/** 账户功能（阶段 2）上线前为 false：需要登录的项目暂时照常开放，注册页显示"还在做" */
export const ACCOUNTS_READY = false

/** upcoming：首页上「建设中」的占位名字 */
export interface Subject { id: string; name: string; color: string; soon?: boolean; upcoming?: string[] }
export const SUBJECTS: Subject[] = [
  { id: 'chinese', name: '语文', color: '#F2604A', upcoming: ['识字乐园', '古诗小径'] },
  { id: 'math', name: '数学', color: '#4FA8E0', upcoming: ['口算码头', '图形工坊'] },
  { id: 'english', name: '英语', color: '#9B7EDE', soon: true },
  { id: 'science', name: '科学', color: '#6CBF5A', soon: true },
]

export interface Project {
  id: string; subject: string; name: string
  /** 正式名称，让家长一眼看懂 */
  what: string; tip: string
  href: string; theme: 'notebook' | 'ink'; grades: [number, number]
  /** trial：试玩期内游客可玩；none：必须登录 */
  guest: 'trial' | 'none'
  /** 单次和单日积分上限，服务器据此拒绝不合理的上报 */
  points: { perEvent: number; perDay: number }
}
export const PROJECTS: Project[] = [
  { id: 'calligraphy', subject: 'chinese', name: '墨香书院', what: '硬笔书法', tip: '一笔一画写好字',
    href: '/play/calligraphy', theme: 'ink', grades: [1, 6], guest: 'none', points: { perEvent: 200, perDay: 1000 } },
  { id: 'sudoku', subject: 'math', name: '数独山谷', what: '数独', tip: '用小侦探的眼睛找数字',
    href: '/play/sudoku', theme: 'notebook', grades: [1, 6], guest: 'trial', points: { perEvent: 200, perDay: 3000 } },
]
export const project = (id: string | null) => PROJECTS.find(p => p.id === id)
export const subjectOf = (p: Project) => SUBJECTS.find(s => s.id === p.subject)!
