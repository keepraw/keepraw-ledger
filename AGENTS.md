<!-- ops:common:start 这一段从 keepraw/ops 的 AGENTS-common.md 原样复制，不要在项目里改 -->
## 通用规则

### 改动范围

- 只做任务要求的事。不顺手重构、改名、挪文件、调格式。
- 不经用户同意，不新增框架、不新增依赖、不换构建工具、不升级大版本。确实需要时先问，说明要加什么、为什么现有的不够。
- 沿用本仓库已有的目录结构、命名方式、错误处理方式和测试方式。和你的习惯不同也照仓库的来。
- 不写防御性代码：不为不会发生的情况加判断、兜底、重试。
- 不删除、不跳过已有的测试。

### 配置和日志

- 配置只从环境变量读，本地放在 `.env`。新增一项配置时同时写进 `.env.example` 并加一句说明。
- 密钥不进仓库，不进日志，不进报错信息。
- 日志打到标准输出，不写日志文件。

### 测试

- 改了代码就跑本仓库的测试命令（见下方“本项目”）。
- 只汇报实际跑过的测试。没跑的、跑不了的，直接说没跑。

### 部署

- 部署遵守 keepraw/ops 的 `DEPLOY-STANDARD.md`，要点：
  - 80/443 只归宿主机 Caddy，项目不带反向代理、证书、CA。
  - 容器端口只绑 `127.0.0.1`，端口号用 `DEPLOY.md` 里登记的那个，不许换。新项目从 keepraw/ops 的 `registry.md` 领下一段空闲端口，并在报告里写明领了哪一段。
  - 目录 `/opt/<项目名>`；`compose.yaml` 写 `name:`，不写 `container_name`，不建自定义网络。
  - 站点配置只有一个来源：仓库里的 `deploy/site.caddy`，或者由安装脚本生成，二选一。服务器上只有 `/etc/caddy/sites/<项目名>.caddy` 一份，不留副本。
- 不许自行设计新的部署架构。现有方式解决不了时，停下来问用户。
- 改了部署（端口、域名、数据位置、备份方式）就在同一次任务里更新 `DEPLOY.md`，端口变了时，告诉用户需要更新 keepraw/ops 的 `registry.md`。

### 文档

- `README.md` 的章节和顺序固定：这是什么、本地运行、测试、配置、部署（只写一句“见 DEPLOY.md”）。
- `DEPLOY.md` 的章节和顺序固定：基本信息、首次部署、升级、备份、恢复、下线。
- 文档用平实的话写，写具体的命令和路径。行为变了就在同一次任务里改文档。

### Git

- 一次任务一个分支、一个 PR，不直接推到主分支。
- 提交说明写做了什么，一句话。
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
