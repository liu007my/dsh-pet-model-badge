# 桌宠模型徽标（dsh-pet-model-badge）

[![release](https://img.shields.io/github/v/release/liu007my/dsh-pet-model-badge)](https://github.com/liu007my/dsh-pet-model-badge/releases) [![license](https://img.shields.io/github/license/liu007my/dsh-pet-model-badge?color=orange)](https://github.com/liu007my/dsh-pet-model-badge/blob/main/LICENSE) [![dsh](https://img.shields.io/badge/DSH-%E2%89%A5%200.2.2--rc.2-8A2BE2)](https://github.com/PC2005-cloud/dsh-pet)

给 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 鲸鱼娘桌宠加一条两行式边条，解决三件事：**她到底在用哪个模型**、**一键换/藏**、**她偷偷花了多少钱**。

```
🟢 桌宠 · 本地 · Qwen3.5-4B · 在线                    ▸
[峰] [余额:7.55元] [👁] [¥0.003]
```

## 功能

| 功能 | 说明 |
|---|---|
| **真实路由状态** | 每 30 秒用桌宠同一条 LLM 路由发 1 token 探针，本地不可达时圆点变红、边框泛红——不会再出现"以为在跑本地、其实已回落云端" |
| **模型切换** | 点边条展开面板，分「碎碎念」「对话」两组，列出 DSH 里所有可选模型，选中即时写入桌宠配置并重载 |
| **深度隐藏** | 眼睛按钮一下关掉 `display / whisperEnabled / workStatusEnabled / balanceEnabled` 四项，不是遮挡而是停用；恢复时原样还原 |
| **峰谷状态** | 本地时钟判断（高峰 08:30–24:30），峰红谷绿 |
| **账户余额** | 显示桌宠已查到的账户余额，**点击立即刷新** |
| **云端开销** | 只统计桌宠自身调用（`sessionId === "dsh-pet"`），按官方 V4.1-Flash 价格折算到 3 位小数，悬停可看 token 明细 |

## 安装

本插件未发布到 npm，`dsh plugin ... add dsh-pet-model-badge` 会把包名原样交给 pnpm 去 npm registry 解析，必然报 `ERR_PNPM_FETCH_404`。请用下面任一方式。

**方式一：索引源（推荐，图形界面）**

DSH →「插件」→「实验性插件」→「自定义插件市场」→「发现」→「添加索引源」，粘贴：

```
https://liu007my.github.io/dsh-pet-model-badge/index.json
```

添加后市场中即出现「桌宠模型徽标」，点安装即可。

**方式二：命令行直接指向 Git 仓库**

```sh
dsh plugin --profile <profile> add github:liu007my/dsh-pet-model-badge
```

需要锁定版本时在末尾加 `#<commit-sha>`，例如 `#c1747a0f9578cad126cd73ee15d6ae0fa3ec8c79`（与 `docs/index.json` 里 pin 的是同一个提交，即 v1.4.3）。

**方式三：离线包**

从 [Releases](https://github.com/liu007my/dsh-pet-model-badge/releases) 下载 `dsh-pet-model-badge-1.4.3.tgz`，按本地 tarball 添加：

```sh
dsh plugin --profile <profile> add file:<tgz 绝对路径>
```

`dsh plugin` 会把参数原样转发给 pnpm，pnpm 支持 `file:` 指向的本地 tarball。附件与 tag `v1.4.3` 的代码文件逐字节相同（`package/` 下 9 个文件）。

> **两种安装路径的依赖不一样**：从索引源安装 git 源时底层是 `git+https://…#<commit>`，pnpm 需要调用本机 `git` 可执行文件，机器上没装 git 会卡在这一步；而 `github:` 简写一般由 pnpm 走 codeload tarball 下载，通常不需要 git。装不上时先确认 `git --version` 能跑。

`<profile>`：桌面应用填 `desktop`，`dsh web` 填 `web`。装完刷新页面（或重启应用）。

## 依赖

- 已安装 **dsh-pet**（路由前缀 `/dsh-pet-7340`）；未安装时边条显示读取失败，不影响页面其他功能。
- DSH ≥ 0.2.2-rc.2。

## 计费口径

单位为元 / 百万 tokens，默认取 DeepSeek V4.1-Flash 闲时价：

| 项目 | 单价 |
|---|---|
| 输入（缓存命中） | 0.02 |
| 输入（未命中） | 1 |
| 输出 | 4 |
| 高峰时段（08:30–24:30） | ×2 |

只统计 `sessionId === "dsh-pet"` 的调用，主对话、标题生成、本插件探针都不计入。

## 数据位置

- `$DSH_HOME/pet-model-badge/spend.json` —— 累计与按天开销（保留 60 天）
- `$DSH_HOME/pet-model-badge/prefs.json` —— 上次的显示模式

## 已知限制

- 深度隐藏通过 `PUT /config` 整份写入实现，会重置桌宠其他用户层设置（物理参数、表情包等）为默认值。
- 余额数据来自桌宠的周期查询（默认 30 分钟），不点刷新时可能是旧值。
- 边条宽度自适应，但嵌套在 DSH 的 `shell.overlay` 中，需 `createPortal` 到 `body` 才能正确固定定位。
- 从索引源安装等于走 git 源，要求本机有 `git`；`github:` 简写走 tarball 通常不需要。详见「安装」里的说明。

## 相关项目

- **[dsh-pet](https://github.com/PC2005-cloud/dsh-pet)** —— 上游依赖，DSH 桌面宠物（鲸鱼娘）。配合本插件的效果见上方示意图；插件只负责在它旁边挂一条模型 / 开销边条，离开 dsh-pet 无法独立工作。安装顺序请先装 dsh-pet，再装本插件。

## 如何被收录到 DSH Plugin Hub

DSH 插件市场（[dsh-plugin.org](https://dsh-plugin.org/)）是定期扫描 GitHub 仓库自动生成的索引站，不需要发邮件投稿，判断依据全部来自仓库自身的信号。下面这些条件是按站点[提交页说明](https://dsh-plugin.org/zh/submit)整理的，**具体规则以站点当前说明为准**（站点可能调整）；缺任意一项，仓库不会进入收录列表。

| 检查项 | 要求 | 本仓库 |
|---|---|---|
| 仓库公开 | public 且非归档 | ✅ |
| GitHub topic | 必须含 `dsh-plugin` | ✅ 已加 `dsh-plugin` / `deepseek-harness` / `desktop` / `plugin` / `web` |
| README 安装命令 | 完整可复制的 `dsh plugin ... add ...` | ✅ 见「安装」 |
| README 收录声明 | 必须含指向 dsh-plugin.org 的授权行 | ✅ 见下方 |
| `package.json` | 位于仓库根目录 | ✅ |
| 插件入口 | 导出 `apply(ctx)` | ✅ `index.js` |
| 信任信号 | 许可证、支持的 profile、DSH 版本、权限说明 | ✅ MIT / `desktop`·`web` / ≥ 0.2.2-rc.2 |

**收录声明**（官方要求此行逐字保留，缺少即不收录）：

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

登记流程：

1. 仓库保持公开，并在仓库设置里添加 topic `dsh-plugin`（没有这一项一定不会被扫到）。
2. README 写清安装命令、许可证、兼容的 DSH 版本——这三项是站点的卡片信息来源。
3. 到 [提交页](https://dsh-plugin.org/zh/submit) 登记一次：仓库地址、一句话价值、能力分类、安装命令、截图、补充说明。本插件的分类填「界面与体验」。
4. 审核通过后站点自动生成条目并定期刷新，Star / 更新时间随仓库同步；之后用户可在 DSH 的「设置 → 插件市场」里搜索「桌宠模型徽标」直接安装。
5. 想在自己的 README 放收录徽章，可从提交页复制代码，把链接换成本插件在站内的详情页地址。

被跳过的常见原因：仓库非公开、缺 `dsh-plugin` topic、README 没有安装命令、入口未导出 `apply(ctx)`、根目录缺 `package.json`。

## 许可

MIT
