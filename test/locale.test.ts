import test from 'node:test'
import assert from 'node:assert/strict'
import { locale } from '../src/locale'
test('US English, explicit choice and saved language override geolocation', () => {
  const pick = (country: string, path = '', cookie = '', language = 'zh-CN') =>
    locale(
      Object.assign(
        new Request('https://sharex.us/' + path, { headers: { cookie, 'accept-language': language } }),
        { cf: { country } },
      ) as unknown as Request,
    ).lang
  assert.equal(pick('US'), 'en')
  assert.equal(pick('US', 'launch?lang=zh'), 'zh')
  assert.equal(pick('US', '?billing=success', 'sx_lang=zh'), 'zh')
  assert.equal(pick('CN', 'en', 'sx_lang=zh'), 'en')
  assert.equal(pick('CN'), 'zh')
  assert.equal(pick('CN', '', 'sx_lang=en'), 'en')
  assert.equal(pick('', '', '', 'en-US'), 'en')
})
test('fixed language pages stay indexable across locations and cookie choices', () => {
  for (const [path, lang] of [
    ['zh', 'zh'],
    ['en', 'en'],
  ]) {
    const request = Object.assign(
      new Request('https://sharex.us/' + path, {
        headers: { cookie: 'sx_lang=' + (lang === 'zh' ? 'en' : 'zh') },
      }),
      { cf: { country: 'US' } },
    )
    assert.equal(locale(request as unknown as Request).lang, lang)
  }
})
