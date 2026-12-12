<!-- ops:version v1.0.0 -->

<!-- ops:common:start 这一段从 keepraw/ops 的 AGENTS-common.md 原样复制，不要在项目里改 -->
## 通用规则

### 改动范围

- 只改任务涉及的内容，不做无关的重构、改名、文件移动或格式调整。
- 新增框架或依赖、更换构建工具或升级大版本前，说明要改什么、现有方案为什么不够用，并征得用户同意。
- 沿用仓库的目录结构、命名、错误处理和测试方式。
- 只针对实际可能出现的情况添加判断、兜底逻辑或重试。
- 不得删除或跳过已有测试。

### 配置和日志

- 程序只从环境变量读取配置。本地开发使用 `.env`。新增配置项时，在 `.env.example` 中列出变量名并说明用途。
- 仓库、日志和错误信息中不得包含密钥。
- 日志只写入标准输出，不写入文件。

### 测试

改动代码后，执行下方“本项目”中列出的测试命令。报告中只列实际运行过的测试结果，其余测试注明“未运行”。

### 部署

部署遵循 keepraw/ops 的 [`DEPLOY-STANDARD.md`](https://github.com/keepraw/ops/blob/main/DEPLOY-STANDARD.md)。不得自行更改部署架构。现有方案无法满足需求时，暂停并征求用户意见。

- 80 和 443 端口仅供宿主机 Caddy 使用。项目不另设反向代理，不自带证书或 CA。
- 容器端口只绑定 `127.0.0.1`，不得更换 `DEPLOY.md` 中登记的端口号。
- 新项目从 keepraw/ops 的 [`registry.md`](https://github.com/keepraw/ops/blob/main/registry.md#端口登记) 选取下一段空闲端口，并在任务报告中注明范围。
- 项目部署在 `/opt/<项目名>`。在 `compose.yaml` 中设置 `name:`，省略 `container_name`，不创建自定义网络。
- 站点配置从仓库的 `deploy/site.caddy` 复制，或由安装脚本生成。服务器上只保留 `/etc/caddy/sites/<项目名>.caddy` 一份。
- 修改部署时（包括端口、域名、数据位置和备份方式），同步更新 `DEPLOY.md`。端口变更还需提醒用户更新 keepraw/ops 的 `registry.md`。

### 文档

| 文件 | 章节名称和顺序（固定） |
| --- | --- |
| `README.md` | 这是什么、本地运行、测试、配置、部署 |
| `DEPLOY.md` | 基本信息、首次部署、升级、备份、恢复、下线 |

`README.md` 的“部署”一节只写“见 DEPLOY.md”。

文档使用平实的中文，注明具体命令和路径。行为变更时同步更新文档。

### Git

- 每个任务使用一个分支，提交一个 PR。不得直接推送到主分支。
- 提交说明用一句话概括改动。
<!-- ops:common:end -->

## 本项目

以下内容优先于上面的通用规则。

### 这是什么

Keepraw-Ledger 在浏览器里解析国内六家银行的信用卡账单，支持核对交易、对账和备份。账本保存在使用者的浏览器里。

### 技术栈

React、TypeScript 和 Vite，使用 Dexie 读写 IndexedDB。CI 使用 Node.js 22、npm、ESLint、Vitest 和 Playwright（Chromium）。

### 目录

- `web/src/` 包含界面、账单解析、账本存储和备份逻辑。
- `web/tests/` 和 `web/e2e/` 分别存放 Vitest 和 Playwright 测试。`golden/` 存放冻结的历史回归样本。
- `docs/` 存放项目文档，`.github/workflows/` 存放检查和发布流程。

### 命令（本地运行、测试、检查格式和类型）

- 在 `web/` 下执行 `npm ci` 安装锁定的依赖，执行 `npm run dev` 启动本地应用。
- 单元和集成测试用 `npm test`。浏览器测试先执行 `npx playwright install --with-deps chromium`，再执行 `npm run test:e2e`。
- 代码检查用 `npm run lint`，类型检查用 `npm run typecheck`。独立的格式检查命令为“未知”。
- 生产构建用 `npm run build`，依赖审计用 `npm audit --audit-level=high`。以上命令均在 `web/` 下执行。

### 不许动的地方

- `golden/` 下已提交的回归样本是冻结的，不得为使测试通过而重新生成。
- 不得提交真实账单原件、未脱敏的交易记录、日志、数据库或备份文件。

### 本项目的特殊约定

- 本项目部署在 GitHub Pages。通用规则“部署”一节中关于 Caddy、端口、`/opt` 目录和 Compose 的条目不适用。
- 通用规则中的 README 章节顺序只约束新项目。本项目沿用已有 README 的章节和顺序，在现有部署说明处链接 `DEPLOY.md`。
- 提交身份以本文件末尾的 “Git commit identity” 一节为准。

# Git commit identity

Before creating or amending commits in this repository, set the local identity:

```sh
git config --local user.name "keepraw"
git config --local user.email "49091395+keepraw@users.noreply.github.com"
git config --local user.useConfigOnly true
```

The managed Codex environment can restore a different global Git identity. Do not
rely on global defaults. Check both `git var GIT_AUTHOR_IDENT` and
`git var GIT_COMMITTER_IDENT` before committing: both must use the exact name and
email above. Remove conflicting `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`,
`GIT_COMMITTER_NAME`, `GIT_COMMITTER_EMAIL`, `EMAIL`, or injected Git identity
configuration from the commit process. Do not print tokens or unrelated
environment/configuration values while investigating overrides.

After pushing, verify GitHub's commit API reports both `author.login` and
`committer.login` as `keepraw`. Ordinary commits must never be attributed to
`zzvw`. Official GitHub merges may retain a verified `web-flow` committer.

The `Commit identity` workflow checks every new PR commit using trusted base
branch policy and GitHub API attribution. Identity or API verification failures
must be fixed before merging; do not bypass the check.

## 界面设计规范

设计或修改界面前，先阅读 Keepraw 品牌理念与 Web 设计规范。使用 `design-v1.1.1` 的官方 Logo、主题和组件样式。

- 品牌理念：https://raw.githubusercontent.com/keepraw/brand/design-v1.1.1/README.md
- Web 设计规范：https://raw.githubusercontent.com/keepraw/brand/design-v1.1.1/design-system/README.md
- 本仓库的副本在 `web/src/keepraw/`，版本记在该目录的 `VERSION`。这些文件只从 keepraw/brand 整体更新，不要在本仓库里修改。
