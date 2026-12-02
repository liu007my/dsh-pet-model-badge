# 桌宠模型徽标（dsh-pet-model-badge）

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

需要锁定版本时在末尾加 `#<commit-sha>`，例如 `#f119ac99bbad5684dadb02428d2f009ea42095d1`。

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

## 许可

MIT
