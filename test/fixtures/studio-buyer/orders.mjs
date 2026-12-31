// Trusted mock gateway only. Neither renew nor revoke is exposed to buyers.
export const ttl = 86400000
export function store(catalog, now = Date.now) {
  const orders = new Map(), events = new Set()
  const key = (owner, order) => JSON.stringify([owner, order])
  function receipt(owner, order) {
    const row = orders.get(key(owner, order))
    if (!row) return {state:'unpaid'}
    if (row.revoked) return {state:'revoked'}
    if (now() >= row.until) return {state:'expired'}
    return {state:'delivered', until:row.until, text:row.text}
  }
  return {
    receipt,
    accept(owner, order, proof) {
      if (!owner || !Object.hasOwn(catalog, order) || proof.order !== order ||
          proof.owner !== owner || proof.currency !== 'usd' || proof.cents !== 2500 ||
          proof.status !== 'paid' || proof.scope !== 'merchant' ||
          typeof proof.event !== 'string' || !proof.event.trim() || events.has(proof.event)) return false
      const id = key(owner, order)
      if (orders.has(id)) return false
      events.add(proof.event)
      orders.set(id, {until:now()+ttl, text:catalog[order], revoked:false})
      return true
    },
    renew(owner, order) {
      if (receipt(owner, order).state !== 'expired') return false
      orders.get(key(owner, order)).until = now()+ttl
      return true
    },
    revoke(owner, order) {
      const row = orders.get(key(owner, order))
      if (!row || row.revoked) return false
      row.revoked = true
      return true
    },
    size:()=>orders.size
  }
}
