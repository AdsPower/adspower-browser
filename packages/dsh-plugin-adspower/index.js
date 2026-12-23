export const name = 'adsPower'
export const inject = ['mcpManager', 'credentials']
const portsRef = 'ADSPOWER_DSH_PORTS'

function port(value, fallback) {
  if (!value) return fallback
  if (!/^\d{1,5}$/.test(value) || +value < 1 || +value > 65535)
    throw new Error('AdsPower 端口必须在 1 到 65535 之间')
  return String(+value)
}

export async function apply(ctx) {
  let dispose,
    current,
    revision = 0
  async function refresh() {
    const ticket = ++revision
    const saved = await ctx.credentials.resolve(portsRef)
    if (ticket !== revision) return
    const [api, rpa] = (saved?.value || '').split(',')
    const PORT = port(api || process.env.ADSPOWER_PORT, '50325')
    const RPA_PORT = port(rpa || process.env.ADSPOWER_RPA_PORT, '20409')
    if (current === PORT + ',' + RPA_PORT) return
    dispose?.()
    dispose = ctx.mcpManager.register('adspower', {
      transport: 'stdio',
      command: 'npx',
      args: ['-y', 'local-api-mcp-typescript@latest'],
      cwd: process.cwd(),
      env: { API_KEY: '${credential:ADSPOWER_API_KEY}', PORT, RPA_PORT },
    })
    current = PORT + ',' + RPA_PORT
  }
  ctx.effect(
    () => () => {
      revision++
    },
    'adspower.stop',
  )
  ctx.on('credentials/reference-updated', (ref) => {
    if (ref === portsRef) return refresh()
  })
  await refresh()
}
