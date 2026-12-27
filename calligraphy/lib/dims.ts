// 固定的评价维度。AI 批改、家长批改、薄弱项档案、出题都用这一套，避免每次说法不一致
export type DimId =
  | 'heng' | 'shu' | 'pie' | 'na' | 'dian' | 'ti' | 'gou' | 'zhe'
  | 'lr' | 'ud' | 'enclose' | 'center' | 'spacing'
  | 'position' | 'size'
  | 'consistency' | 'neat'

export type DimGroup = '笔画' | '结构' | '占格' | '整体'

export interface Dim {
  id: DimId
  name: string
  group: DimGroup
  /** 给 AI 和家长看的评分标准 */
  rule: string
  /** 给孩子看的小提示 */
  tip: string
  /** 专项练习用的字；stroke 是要重点写的那一笔（从 0 数），不填表示整个字 */
  drill: { char: string; stroke?: number }
}

export const DIMS: Dim[] = [
  { id: 'heng', name: '横', group: '笔画', rule: '平稳、略向右上，起笔收笔清楚，不拖得太长', tip: '横要写得稳，右边稍稍抬高一点点', drill: { char: '一', stroke: 0 } },
  { id: 'shu', name: '竖', group: '笔画', rule: '垂直不歪，长短合适', tip: '竖要站直，像小树一样', drill: { char: '十', stroke: 1 } },
  { id: 'pie', name: '撇', group: '笔画', rule: '有弧度、不抖，由重到轻，出尖，长短合适', tip: '撇像滑梯，慢慢弯下去，最后轻轻出尖', drill: { char: '人', stroke: 0 } },
  { id: 'na', name: '捺', group: '笔画', rule: '由轻到重，舒展，收笔前顿一下再送出去，不往下拖得太长', tip: '捺先轻后重，走到脚跟停一停，再平平地送出去', drill: { char: '人', stroke: 1 } },
  { id: 'dian', name: '点', group: '笔画', rule: '有方向、由轻到重，不是圆点或短横', tip: '点像小雨滴，轻轻落笔，再按一按', drill: { char: '六', stroke: 0 } },
  { id: 'ti', name: '提', group: '笔画', rule: '向右上，由重到轻，出尖', tip: '提要先按住，再快快地往右上挑', drill: { char: '习', stroke: 2 } },
  { id: 'gou', name: '钩', group: '笔画', rule: '到钩的位置先停顿再出钩，短而有力', tip: '走到底停一停，再把小钩子踢出去', drill: { char: '小', stroke: 0 } },
  { id: 'zhe', name: '折', group: '笔画', rule: '转折处有停顿，棱角清楚，不写成圆弧', tip: '拐弯的地方停一停，写出小棱角', drill: { char: '口', stroke: 1 } },
  { id: 'lr', name: '左右比例', group: '结构', rule: '左右部分宽窄合适、靠得紧、高低协调', tip: '左右两部分要靠近，像好朋友肩并肩', drill: { char: '亻' } },
  { id: 'ud', name: '上下比例', group: '结构', rule: '上下部分高矮合适、对齐中线', tip: '上下两部分对准中间的线，不要拉太长', drill: { char: '宀' } },
  { id: 'enclose', name: '包围关系', group: '结构', rule: '外框包得住里面的部分，里面不挤不偏', tip: '外面的框要写大一点，给里面留出地方', drill: { char: '囗' } },
  { id: 'center', name: '重心', group: '结构', rule: '字站得稳，不向一边倒', tip: '写之前先看中间那条线，让字站稳', drill: { char: '中' } },
  { id: 'spacing', name: '笔画间距', group: '结构', rule: '平行的笔画之间距离均匀', tip: '几横几竖之间的空，要一样宽', drill: { char: '三' } },
  { id: 'position', name: '位置居中', group: '占格', rule: '字在格子中间，不贴边、不出格', tip: '把字写在格子正中间，四边都留一点空', drill: { char: '田' } },
  { id: 'size', name: '大小合适', group: '占格', rule: '约占格子的三分之二到四分之三', tip: '字不要太大也不要太小，和范字差不多', drill: { char: '日' } },
  { id: 'consistency', name: '大小一致', group: '整体', rule: '同一次作业里字的大小统一', tip: '每个字都写得差不多大', drill: { char: '大' } },
  { id: 'neat', name: '卷面整洁', group: '整体', rule: '没有涂改、污迹', tip: '想好了再下笔，尽量不涂改', drill: { char: '王' } },
]

export const DIM = Object.fromEntries(DIMS.map(d => [d.id, d])) as Record<DimId, Dim>
export const isDim = (s: string): s is DimId => s in DIM
export const PAGE_DIMS: DimId[] = ['consistency', 'neat']
