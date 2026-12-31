import { day } from '../shared'
import type { Staff, TeamTask } from './types'

export const success: Staff = {
  id: 'success',
  name: '客户成功经理',
  mission: '陪用户完成首次发布与复盘，提前说明账期变化对排期的影响。',
  run(state, now) {
    const { workspace, posts } = state
    const bill = workspace ? state.billing : null
    const demoCount = workspace
      ? 0
      : posts.filter((p) => p.status === 'draft' && !p.id.startsWith('sample-')).length
    const trial = bill?.status === 'trial' && bill.access && bill.trialEnd > now
    const days = trial ? Math.ceil((bill.trialEnd - now) / day) : 0
    const active = posts.filter((p) => p.status !== 'cancelled')
    const drafts = active.filter((p) => p.status === 'draft')
    const first = trial && !active.length
    const stale =
      trial && drafts.length && drafts.length === active.length && drafts.every((p) => p.updated <= now - day)
        ? drafts.reduce((a, b) => (a.updated < b.updated ? a : b))
        : undefined
    const delivered = active.filter((p) => p.status === 'sent' || p.status === 'done')
    const total = (key: 'clicks' | 'leads' | 'sales') => delivered.reduce((n, p) => n + (p[key] ?? 0), 0)

    // Scheduling uses due time. Updates can also reflect bookkeeping, not customer activity.
    const lastDue = Math.max(0, ...delivered.map((p) => p.due))
    const gap = Math.floor((now - lastDue) / day)
    const paid = bill?.status === 'active' && bill.access
    const restart =
      paid &&
      !bill.cancelAtEnd &&
      lastDue > 0 &&
      gap >= 14 &&
      delivered.length === active.length &&
      !state.routine
    const pending = !!bill && (bill.status === 'pending' || !!bill.pending)
    const due = bill?.status === 'past_due'
    const ending = paid && bill.cancelAtEnd
    const beyond = (until: number) => active.filter((p) => p.status === 'scheduled' && p.due >= until).length
    const trialCloses = trial && days <= 2 && !pending
    const afterTrial = trialCloses ? beyond(bill.trialEnd) : 0
    const afterPlan = ending ? beyond(Math.max(bill.paidUntil, bill.trialEnd)) : 0
    const paused =
      bill && !bill.access && !pending && (bill.status === 'expired' || bill.status === 'canceled')
    const stopped = posts.filter(
      (p) => p.status === 'cancelled' && p.detail.startsWith('试用或订阅结束，排期已取消'),
    ).length

    const tasks: TeamTask[] = [
      {
        id: 171,
        title: '保留演示中的草稿',
        metric: '本机自建草稿数',
        action: workspace ? 'calendar' : 'signup',
        priority: workspace ? 0 : demoCount ? 2 : 1,
        evidence: workspace ? '已进入工作区' : `本机有 ${demoCount} 份自建草稿，不含演示样本`,
        next: workspace
          ? '继续在当前工作区处理实际内容，无需重复注册。'
          : demoCount
            ? '先复制需要的文案，再创建工作区。演示草稿不会自动迁移。'
            : '需要保存实际发布记录时，创建工作区并妥善保存首次显示的登录密钥。',
      },
      {
        id: 172,
        title: '完成首份试用草稿',
        metric: '试用期有效内容数',
        action: 'compose',
        priority: first ? (days <= 2 ? 3 : 2) : 0,
        evidence: trial
          ? `可见内容中有 ${active.length} 条未取消，试用剩余约 ${days} 天`
          : '当前无进行中的试用',
        next: '从一个受众的一个问题开始，先生成单渠道草稿，再逐句核对。',
        draft: '用工作区产品资料和目标受众，写一条回答常见问题的短帖。结尾只留一个可验证的行动，不杜撰效果。',
      },
      {
        id: 173,
        title: '跟进待审的首批草稿',
        metric: '草稿停留天数',
        priority: stale ? 2 : 0,
        evidence: stale
          ? `可见内容中尚无提交记录，最久一稿已有 ${Math.floor((now - stale.updated) / day)} 天未更新`
          : '未发现试用首批草稿整体停滞一天的情况',
        next: '挑一份草稿，核对事实、账号和时间。暂不接入渠道也可以先安排手动发布。',
        ...(stale ? { action: 'post', postId: stale.id } : { action: 'calendar' }),
      },
      {
        id: 174,
        title: '复盘试用成果',
        metric: '已交付内容累计反馈',
        action: 'tracking',
        priority: trial && delivered.length ? 1 : 0,
        evidence: trial
          ? `已提交或确认完成 ${delivered.length} 条，累计 ${total('clicks')} 次点击、${total('leads')} 条线索、${total('sales')} 单`
          : '无试用期复盘任务',
        next:
          total('leads') || total('sales')
            ? '选出一条带来实际反馈的内容，记录客户提出的问题，作为下一次选题。'
            : '打开已提交内容核实发布状态，补录已确认的咨询与成交。点击可能来自预览。',
      },
      {
        id: 175,
        title: '检查试用到期前的排期',
        metric: '跨试用期排期数',
        action: 'calendar',
        priority: trialCloses ? (afterTrial ? 3 : 1) : 0,
        evidence: trialCloses
          ? `试用剩余约 ${days} 天，${afterTrial} 条排期在试用结束时或之后`
          : '暂无临近到期的试用排期检查',
        next: '免卡试用到期不会自动扣款。未转付费时排期会停止，请提前保存文案并核对交付时间。',
      },
      {
        id: 176,
        title: '恢复中断的发布节奏',
        metric: '距最近交付排期天数',
        action: 'compose',
        priority: restart ? 1 : 0,
        evidence: restart
          ? `最近交付内容的计划日期距今 ${gap} 天，未见待办或周期计划`
          : '未触发两周发布间隔提醒',
        next: '若仍在推广，先写一条近期变化，核对后决定是否恢复固定频率。',
        draft: '请基于已提供的产品事实，写一份回应老用户常见问题的短稿。缺少近期变化时不编造更新。',
      },
      {
        id: 177,
        title: '核对原结账进度',
        metric: '待确认结账',
        action: bill?.ready ? 'billing' : 'support',
        priority: pending ? 3 : 0,
        evidence: pending ? `${bill.pending ?? '订阅'} 结账尚未完成确认` : '未见待确认结账',
        next: !pending
          ? '如有结账疑问，可在原工作区核对订阅状态。'
          : bill?.ready
            ? '刷新原工作区账单。已提交付款时请等待确认，不要重复付款。长时间未更新请联系支持。'
            : '暂时无法在线核对。请提交账单工单，不要重复付款或提供支付凭据。',
      },
      {
        id: 178,
        title: '处理未付账单',
        metric: '未付账单下的访问状态',
        action: bill?.portal ? 'billing' : 'support',
        priority: due ? 3 : 0,
        evidence: due ? `账单未付，当前${bill.access ? '仍可使用已有权益' : '已暂停新发布'}` : '未见欠费状态',
        next: !due
          ? '出现未付账单时，在原工作区核对发票和付款方式。'
          : bill?.portal
            ? '在账单门户核对发票，按需更新付款方式，再回到原工作区刷新。'
            : '门户暂不可用。向支持提交工作区和发票编号，请勿附上银行卡号。',
      },
      {
        id: 179,
        title: '安排停止续费后的交接',
        metric: '跨权益期排期数',
        action: 'calendar',
        priority: ending ? (afterPlan ? 2 : 1) : 0,
        evidence: ending
          ? `已取消续费，${afterPlan} 条排期在现有权益结束时或之后`
          : '未见已停续费且仍生效的订阅',
        next: '核对仍需交付的内容和时间，在本期结束前备份文案与效果记录，并安排后续负责人。',
      },
      {
        id: 180,
        title: '清点到期暂停的内容',
        metric: '因到期取消的排期数',
        action: bill?.ready ? 'billing' : 'support',
        priority: paused ? (stopped ? 2 : 1) : 0,
        evidence: paused
          ? `当前暂停新发布，可见 ${stopped} 条排期因到期取消`
          : '暂无因权益结束而暂停使用的工作区',
        next: !paused
          ? '权益到期后如需恢复发布，请先复核已取消的排期。'
          : bill?.ready
            ? '仍可查阅原有资料。如决定恢复，先核对方案，原有取消项需重新审核排期。'
            : '请保留原稿。在线收款暂未开放，可联系支持核实恢复方式。取消项不会自动恢复，需重新审核。',
      },
    ]
    return tasks
  },
}
