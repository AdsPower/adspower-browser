window.__ModuleLoader__.load({
  id: 'dsh-plugin-adspower',
  factory(require) {
    const { createElement: h, useState, useEffect } = require('react')
    const key = 'ADSPOWER_API_KEY',
      ports = 'ADSPOWER_DSH_PORTS'
    return {
      inject: ['slots', 'remote', 'remote.credentials', 'remote.mcpManager'],
      apply(ctx) {
        function Settings() {
          const [configured, ready] = useState(null)
          const [secret, edit] = useState('')
          const [api, setApi] = useState('')
          const [rpa, setRpa] = useState('')
          const [busy, lock] = useState(false)
          const [message, report] = useState('')
          const [custom, setCustom] = useState(false)
          const store = ctx.remote.credentials
          async function check() {
            const result = await store.describe([key, ports])
            if (!result.ok) throw Error()
            ready(!!result.value[key]?.configured)
            setCustom(!!result.value[ports]?.configured)
          }
          useEffect(() => {
            check().catch(() => report('无法读取配置状态，请重新打开插件。'))
          }, [])
          async function run(save) {
            lock(true)
            report(save ? '正在保存…' : '正在测试 MCP 连接…')
            try {
              if (save) {
                if (!configured && !secret.trim())
                  return report('请填写 API Key。')
                if (api || rpa) {
                  if (
                    ![api, rpa].every(
                      (v) => /^\d{1,5}$/.test(v) && +v > 0 && +v <= 65535,
                    )
                  )
                    return report(
                      '修改端口时请同时填写两个端口，范围为 1–65535。',
                    )
                  if (!(await store.set(ports, api + ',' + rpa)).ok)
                    throw Error()
                  setApi('')
                  setRpa('')
                }
                if (secret.trim() && !(await store.set(key, secret.trim())).ok)
                  throw Error()
                edit('')
                await check()
                report('已保存，DSH 会自动连接。')
              } else {
                const answer = await ctx.remote.mcpManager.probe(
                  'adspower',
                  AbortSignal.timeout(45000),
                )
                report(
                  answer.ok && answer.value.ok
                    ? 'MCP 连接成功，发现 ' +
                        answer.value.toolNames.length +
                        ' 个工具。此测试不验证 AdsPower 密钥。'
                    : 'MCP 连接失败，请检查 Node.js、npx 和网络。',
                )
              }
            } catch {
              report(
                save
                  ? '保存配置失败，请重新打开检查配置。'
                  : '测试失败，请检查 MCP 服务。',
              )
            } finally {
              lock(false)
            }
          }
          function field(label, value, change, placeholder, password = false) {
            return h(
              'label',
              { style: { display: 'grid', gap: 6 } },
              label,
              h('input', {
                type: password ? 'password' : 'text',
                autoComplete: 'off',
                value,
                placeholder,
                disabled: busy,
                onChange: (e) => change(e.target.value),
                style: {
                  padding: 10,
                  border: '1px solid #8887',
                  borderRadius: 8,
                  color: 'inherit',
                  background: 'transparent',
                },
              }),
            )
          }
          const button = (label, save) =>
            h(
              'button',
              {
                type: 'button',
                disabled:
                  busy ||
                  configured === null ||
                  (save
                    ? !(secret.trim() || api || rpa)
                    : !configured || !!(secret || api || rpa)),
                onClick: () => run(save),
                style: {
                  padding: '8px 16px',
                  borderRadius: 8,
                  background: save ? '#2763cf' : '#8883',
                  color: save ? 'white' : 'inherit',
                  cursor: 'pointer',
                },
              },
              label,
            )
          return h(
            'div',
            {
              style: {
                display: 'grid',
                gap: 16,
                maxWidth: 580,
                padding: 20,
                lineHeight: 1.5,
              },
            },
            h(
              'strong',
              null,
              'AdsPower · ',
              configured === null
                ? '读取中'
                : configured
                  ? '已配置密钥'
                  : '待配置',
            ),
            '请在 AdsPower 的 Local API 页面获取 API Key，开启服务后保存配置。',
            field(
              'API Key',
              secret,
              edit,
              configured ? '已配置，留空保留原密钥' : '请输入 API Key',
              true,
            ),
            custom
              ? '已保存自定义端口，留空保留。修改时请同时填写两项。'
              : '留空使用环境变量或默认端口。修改时请同时填写两项。',
            field(
              'Local API 端口',
              api,
              setApi,
              custom ? '保留当前端口' : '默认 50325',
            ),
            field(
              'RPA Plus 端口',
              rpa,
              setRpa,
              custom ? '保留当前端口' : '默认 20409',
            ),
            h(
              'div',
              { style: { display: 'flex', gap: 12 } },
              button('保存配置', true),
              button('测试 MCP 连接', false),
            ),
            h('div', { role: 'status' }, message),
          )
        }
        ctx.slots.inject('plugins.bundle.config', () =>
          ctx.slots.register(
            {
              name: 'plugins.bundle.config',
              key: 'dsh-plugin-adspower',
            },
            Settings,
          ),
        )
      },
    }
  },
})
