// Public Stripe resource IDs belonging to the ShareX monthly catalogue.
// Payment credentials are provided by Cloudflare Worker secrets only.
export const monthlyCatalog = {
  mode: 'live',
  prices: {
    Solo: 'price_1UqjlpD1FiAI3FNg0hlVOSav',
    Team: 'price_1UqjluD1FiAI3FNgFq2WqHw8',
    Agent: 'price_1UqjllD1FiAI3FNgi8MgR8SX',
  },
  portal: 'bpc_1Uqjm0D1FiAI3FNgEzpfvANY',
} as const
