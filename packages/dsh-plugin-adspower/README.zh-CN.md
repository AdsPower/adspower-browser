# AdsPower for DeepSeek Harness

[English](README.md)

通过 DeepSeek Harness 管理本机 AdsPower 环境、查询代理并运行 RPA Plus 工作流。需要 Node.js 20+、npx 和 AdsPower Local API 密钥。插件通过 stdio 启动 `local-api-mcp-typescript@latest`，包内不含密钥。

## 安装与启动

在同一台电脑启动 AdsPower，开启 Local API（默认 50325）。本地 RPA 操作还需要 RPA Plus（默认 20409）。首次使用 npx 需要联网。此包将 AdsPower MCP 工具接入指定的 Web 配置，包含写入和执行能力，请只在可信环境中启用。

## 在桌面版或 Web 中配置

打开「插件 → 已安装插件 → dsh-plugin-adspower」。首次使用显示「待配置」。从 AdsPower 的 Local API 页面复制 API Key，粘贴到密钥框并保存。密钥通过 DSH 凭据服务保存，不会回显。请只连接可信的 DSH 主机。未提供密钥时插件等待配置，保存后自动连接。

端口留空会保留现有设置。修改时请一起填写两个端口。已保存的设置优先于环境变量。点击「测试 MCP 连接」检查工具加载。验证密钥请再执行下方的只读查询。若提示鉴权失败，请更新密钥并保存。

## 可选的命令行配置

安装本地包时在压缩包所在目录执行以下命令。需要可用的 dsh CLI。

```sh
dsh plugin --profile web add ./dsh-plugin-adspower-0.1.1.tgz
```

如已发布到 npm，也可以使用 `dsh plugin --profile web add dsh-plugin-adspower@0.1.1`。两种方式只选一种。

在 macOS zsh 中启动以下子进程。不要把密钥写进聊天、仓库或日志。桌面图标启动的应用不会自动继承此终端的变量。

如客户端使用自定义端口，在启动 DSH 的同一终端先执行以下示例，替换为实际端口。每项可单独设置，未设置或为空时使用对应默认值。修改后重启 DSH。

```sh
export ADSPOWER_PORT=50326
export ADSPOWER_RPA_PORT=20410
```

启动命令如下。

```zsh
(
  read -rs 'ADSPOWER_API_KEY?AdsPower Local API Key: ' || exit 1
  echo
  [[ -n "$ADSPOWER_API_KEY" ]] || exit 1
  export ADSPOWER_API_KEY
  dsh web
)
```

等待工具加载，试问“只读检查 AdsPower 连接并列出前 3 个环境的名称和序号，不打开浏览器”。再问“列出前 10 个 RPA 流程，不创建或执行任务”。不要将鉴权失败视为空列表。执行批量修改或启动 RPA 前请核实目标及影响。

## 卸载

```sh
dsh plugin --profile web remove dsh-plugin-adspower
```
