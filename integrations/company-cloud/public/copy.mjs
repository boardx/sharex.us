// Allowlisted product claims only. No audience identifiers or server-generated HTML.
export const landingCopy = Object.freeze({
  A: Object.freeze({
    en: Object.freeze({
      title: 'Plan your next 30 days of growth.',
      subtitle: 'Start with a public product description. Get an audience to test, channel drafts and a way to measure progress.',
    }),
    zh: Object.freeze({
      title: '规划接下来 30 天的增长工作',
      subtitle: '从一段公开的产品介绍开始，选择要验证的受众，准备渠道草稿并制定衡量方法。',
    }),
  }),
  B: Object.freeze({
    en: Object.freeze({
      title: 'Turn a product update into private drafts.',
      subtitle: 'Prepare copy for your website, LinkedIn, WeChat Official Account or Xiaohongshu. Review every draft before you share it.',
    }),
    zh: Object.freeze({
      title: '把产品更新写成各渠道的私密草稿',
      subtitle: '为官网、LinkedIn、微信公众号或小红书准备内容。每份草稿都可修改，分享前由你审核。',
    }),
  }),
  C: Object.freeze({
    en: Object.freeze({
      title: 'What would make your launch a success?',
      subtitle: 'Choose a goal, compare two headlines and see what to check at each step of a 30-day launch plan.',
    }),
    zh: Object.freeze({
      title: '这次发布，怎样才算成功？',
      subtitle: '定下一个目标，比较两个标题，再按 30 天发布计划逐步核对成果。',
    }),
  }),
})
export function pickCopy(arm, lang) {
  const copy = typeof arm === 'string' && Object.hasOwn(landingCopy, arm) ? landingCopy[arm] : landingCopy.A
  return lang === 'zh' || lang === 'zh-CN' ? copy.zh : copy.en
}
