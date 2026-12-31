export function locale(request: Request) {
  const url = new URL(request.url)
  const param = url.searchParams.get('lang')
  const choice =
    url.pathname === '/zh'
      ? 'zh'
      : url.pathname === '/en'
        ? 'en'
        : param === 'zh' || param === 'en'
          ? param
          : null
  const cookie = request.headers.get('Cookie')?.match(/(?:^|;\s*)sx_lang=(en|zh)(?:;|$)/)?.[1]
  const country = request.cf?.country
  const lang =
    choice ||
    cookie ||
    (country === 'US' || (!country && /^en\b/i.test(request.headers.get('accept-language') || ''))
      ? 'en'
      : 'zh')
  return { lang, choice }
}
