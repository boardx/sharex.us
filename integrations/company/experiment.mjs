// Model output can affect only a private experiment brief. All operations are a fixed,
// internal menu. No network destination or executable action is parsed from model text.
const briefs = {
  acquisition: {
    免卡试用: '核对中英文注册页的免卡说明与试用期限。',
    注册入口: '比较两个语言入口的注册路径与返回状态。',
  },
  activation: {
    可编辑样例: '允许试用者主动插入样例，编辑后导出文件，再收起样例入口。',
    正文提示: '让空白正文定位到对应的编辑区，并保留已输入的内容。',
  },
  checkout: {
    用量说明: '将日用量示例分别落到三个订阅档位，检查临界值。',
    权益对比: '展示现有套餐权益与续费条件，不创建结账会话。',
  },
  delivery: {
    交付回读: '核对当期权益和两份私稿，重复信号只回读。',
    状态说明: '分别显示未确认、已开通和已回读，避免重复履约。',
  },
  retention: {
    跟进草稿: '保留原稿，另起一份未发布的跟进稿。',
    复用提示: '只在站内原稿展示下一轮可复用的素材。',
  },
}
export function privateExperiment(plan) {
  const advice = plan.advice
  const options = briefs[plan.focus]
  if (
    !options ||
    plan.constraints.pauseExperiment ||
    !advice?.advisoryOnly ||
    !['cloudflare-binding', 'cloudflare-playground'].includes(advice.source) ||
    !Object.hasOwn(options, advice.choice)
  )
    return null
  // An exhausted variant must not silently reappear after the review gate rotates it.
  if (plan.experiment.id !== plan.focus + '-1') return null
  return {
    target: plan.focus,
    idea: advice.hypothesis,
    activity: options[advice.choice],
    stop: advice.stop,
    measure: plan.experiment.metric,
    version: plan.experiment.id,
    due: plan.experiment.reviewAt,
    scope: 'private-rehearsal',
    outcome: null,
  }
}
