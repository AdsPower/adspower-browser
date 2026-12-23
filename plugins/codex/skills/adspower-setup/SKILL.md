---
name: adspower-setup
description: Configure AdsPower environment variables in Codex or verify its connection. 配置 AdsPower 的 API Key、Local API 端口和 RPA 端口，排查未连接。
---

# AdsPower Browser 连接设置

用户仅要求测试时直接进行只读验证。禁止在聊天中索取或显示密钥，不读取密钥文件、不输出环境变量值。

1. 确认 AdsPower 正在运行且已开启 Local API。此插件通过 env_vars 从启动 Codex 的进程继承 API_KEY、PORT、RPA_PORT。没有自动弹出的密钥表单。
2. 引导用户在本机安全输入 AdsPower Local API 密钥。按操作系统参考 [安装说明](../../README.md)，让用户在同一终端启动 Codex。使用默认端口 50325 和 20409 时可不设置 PORT 和 RPA_PORT。避免将通用变量 API_KEY 全局共享给其他程序。
3. 桌面版从图标启动时可能无法继承终端变量。可使用说明中的同名用户级 MCP 配置。若该配置已存在，它会覆盖插件，应先核对配置来源。旧版 codex-mcp.json 不会自动迁移。修改后完全退出并重新启动 Codex。

## 只读验证

先检查 check-status，再调用 get-browser-list，参数为 `{"page":1,"limit":1}`。只报告成功、空列表或脱敏错误，不显示账号数据。连接拒绝先核对客户端和端口，鉴权失败引导用户在本机更新 API_KEY。不要开窗或执行 RPA。
