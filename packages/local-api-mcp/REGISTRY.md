# 发布 AdsPower Browser 到官方 MCP Registry

本仓库手动发布 npm，再用 GitHub Actions 注册同一版本。工作流通过 GitHub OIDC 证明仓库身份，无需配置 npm Token 或 AdsPower API Key。用户在 MCP 客户端本地填写 API_KEY。

## 发布前

将变更合并到 main，在本地使用对应的 main 提交。确保 package.json 的 mcpName 与 server.json 的 name 一致，并同步更新 package.json 的 version、server.json 的 version 和 packages[0].version。

在仓库根目录执行以下检查，发布前排查失败项。

```sh
pnpm --filter local-api-mcp-typescript run build
pnpm test:contracts
cd packages/local-api-mcp
node scripts/check-registry.mjs
npm whoami
npm publish --dry-run --access public
```

打开 [GitHub Actions](https://github.com/AdsPower/adspower-browser/actions/workflows/publish-mcp-registry.yml)，点击 Run workflow，选择 main，保持 publish 未勾选，确认官方校验通过。

## 发布与核对

确认可以向使用 latest 的用户推送稳定版后，在 packages/local-api-mcp 目录执行以下命令。

```sh
npm publish --access public --tag latest
node scripts/check-registry.mjs --published
```

如果该版本已在 npm 发布，只执行第二条检查。若 npm 元数据尚未同步，稍后重试检查。已发布版本缺少 mcpName 时，需要更新版本后重新发布。

再次运行上述工作流，选择 main 并勾选 publish。工作流会再次核对 npm 公开元数据，再登录官方 Registry 并提交。

在 [官方 Registry 查询结果](https://registry.modelcontextprotocol.io/v0.1/servers?search=adspower) 中核对 io.github.AdsPower/adspower-browser 和版本号。Registry 收录与各客户端插件市场的审核相互独立。
