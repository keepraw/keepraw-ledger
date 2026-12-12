## 基本信息

| 项目 | 内容 |
| --- | --- |
| 域名 | [ledger.keepraw.com](https://ledger.keepraw.com/) |
| 托管位置 | GitHub Pages |
| 服务器 | 无，由 GitHub Pages 托管 |
| 目录 | 仓库中的 `web/`，发布目录 `web/dist/` |
| 本机端口 | 无 |
| 公网端口 | 无 |
| 数据位置 | 账本只保存在使用者当前浏览器配置文件中，位于 `https://ledger.keepraw.com` 的 IndexedDB。 |
| 密钥 | 应用无密钥。工作流使用 `GITHUB_TOKEN`，步骤中名为 `GH_TOKEN`。 |
| 外部服务 | GitHub Actions、GitHub Pages、域名解析（DNS）。构建时还使用 npm 和 SheetJS 的下载服务。 |
| DNS 服务商及记录值 | 未知，需要仓库所有者确认 |

## 首次部署

1. 打开仓库的 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。刷新后确认仍显示此选项。[Pages 设置](https://github.com/keepraw/keepraw-ledger/settings/pages)
2. 在同页 **Custom domain** 填入 `ledger.keepraw.com`，点 **Save**。确认保存后显示该域名。
3. 在域名服务商的 `keepraw.com` 解析记录中为 `ledger` 填入所有者确认的 Pages 记录。回到 **Settings → Pages**，等域名检查通过。
4. 打开仓库的 **Actions → Validation → Run workflow**，选择 `main`，再点 **Run workflow**。打开这次运行，确认 `web` 的 **Upload validated GitHub Pages artifact** 和 `deploy` 的 **Deploy GitHub Pages** 都有绿色对勾，再打开域名确认看到账本首页。[Validation 工作流](https://github.com/keepraw/keepraw-ledger/actions/workflows/ci.yml)

## 升级

1. 在仓库的 **Pull requests** 中打开要发布的 PR，将其合并到 `main`。PR 显示 **Merged** 后，打开 **Actions → Validation**，找到这次 `main` 更新触发的运行。
2. 确认最新 `main` 的 `web` 检查通过，再打开 `deploy` 确认 **Deploy GitHub Pages** 有绿色对勾。打开 `https://ledger.keepraw.com/` 确认账本首页可用。需要重新发布当前版本时，执行“首次部署”第 4 步。

## 备份

1. 在平常使用账本的浏览器里打开 **数据与设置**，点 **备份 JSON** 或 **导出完整备份**。将下载文件存入自己保管的文件夹，确认能找到该文件。格式选择见 [README 的存储、隐私和备份说明](README.md#storage-privacy-and-backup)。
2. 验证备份时，用新的浏览器配置文件打开同一域名，按下节第 2 步恢复。核对提示中的账单和交易数量与原账本一致。
3. 恢复或迁移前另存一份备份，确认文件已保存。固定备份周期为“未知，需要仓库所有者确认”。

## 恢复

1. 在要恢复到的浏览器里，如果已有账本，先按上节第 1 步备份，确认副本已保存。合并规则见 [README 的存储、隐私和备份说明](README.md#storage-privacy-and-backup)。
2. 打开 `https://ledger.keepraw.com/`，点 **数据与设置 → 从备份恢复**，选择保存的文件。看到“已恢复”后，核对提示中的账单和交易数量与备份时一致。

## 下线

1. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **Deploy from a branch**，分支选 **None**，点 **Save**。刷新确认分支为 **None**。[Pages 设置](https://github.com/keepraw/keepraw-ledger/settings/pages)
2. 在域名服务商的 `keepraw.com` 解析记录中删除 `ledger.keepraw.com` 指向本项目 Pages 的记录。刷新记录列表，确认该条记录已消失。
