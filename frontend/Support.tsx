import { useState } from 'react'
import { Modal, api, message } from './ui'
export function Support({ close, guest }: { close: () => void; guest: boolean }) {
  const [ticket, setTicket] = useState('')
  const [busy, lock] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal
      title="联系支持"
      close={() => {
        if (!busy) close()
      }}
    >
      {ticket ? (
        <div className="stack">
          <b>工单已提交</b>
          <p>请保存工单号。需要更多信息时，我们会通过你留下的邮箱联系。</p>
          <code className="sxNote sxCode">{ticket}</code>
          <button className="btn" onClick={close}>
            完成
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const data = new FormData(e.currentTarget)
            lock(true)
            setError('')
            try {
              const { id } = await api<{ id: string }>(guest ? '/api/contact' : '/api/support', {
                category: data.get('category'),
                email: data.get('email'),
                message: data.get('message'),
                consent: data.has('agree'),
              })
              setTicket(id)
            } catch (e) {
              setError(message(e))
            } finally {
              lock(false)
            }
          }}
        >
          <p>
            请勿填写密钥、密码或银行卡信息。申请取消订阅或删除数据需要核对身份，提交工单不会立即停止续费。
          </p>
          <label>
            问题类型
            <select name="category">
              <option value="billing">账单与续订</option>
              <option value="help">使用帮助或密钥遗失</option>
              {!guest && <option value="delete">申请删除数据</option>}
            </select>
          </label>
          <label>
            联系邮箱
            <input name="email" type="email" required maxLength={200} />
          </label>
          <label>
            问题描述
            <textarea
              name="message"
              required
              maxLength={1500}
              rows={4}
              placeholder="如需核对付款，请提供 Stripe 账单编号。"
            />
          </label>
          <label className="consent">
            <input type="checkbox" name="agree" required /> 同意保存以上资料用于处理工单和回复。
            <a href="/privacy" target="_blank" rel="noreferrer">
              隐私说明
            </a>
          </label>
          {error && (
            <div role="alert" className="warning">
              {error}
            </div>
          )}
          <button className="btn primary" disabled={busy}>
            提交工单
          </button>
        </form>
      )}
    </Modal>
  )
}
