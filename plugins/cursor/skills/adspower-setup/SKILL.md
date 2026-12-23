---
name: adspower-setup
description: Configure AdsPower Browser, change its Local API key or ports, or test the local MCP connection. 用户要求配置 AdsPower、修改密钥或端口、排查未连接时使用。
---

# AdsPower Browser 连接设置

先确认本机已启动 AdsPower 并开启 Local API。默认 Local API 端口为 50325，RPA Plus 为 20409，以客户端为准。不要在聊天里索取或显示密钥。仅要求检查连接时，直接执行下方只读验证。

1. 用户要求配置或更新密钥时，给出以下原生入口。

在 Cursor 的插件管理页找到 AdsPower Browser，选择 Configure，在配置页填写密钥和端口。保存后重新加载插件，检查 MCP 状态。如果团队市场没有配置入口，请联系团队管理员检查插件的可用范围。

2. 引导用户在原生设置中填写 API_KEY、PORT 和 RPA_PORT。不要在命令行参数中传密钥，不要另外创建配置文件。

## 只读验证

用户完成配置后，使用当前插件的 check-status，再调用 get-browser-list，参数为 `{"page":1,"limit":1}`。只报告成功、空列表或脱敏错误，不显示账号数据。未加载工具时说明尚未连通，提示检查 Node.js、npx 和重启状态。连接拒绝先核对端口，鉴权失败引导重填密钥，不能将接口拒绝解释为空列表。不要开窗或执行 RPA。若用户要求验证本地 RPA，使用 check-status 的 diagnostics 模式，说明端口可达仅代表服务监听。
