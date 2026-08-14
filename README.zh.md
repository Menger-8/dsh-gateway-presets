# dsh-gateway-presets

[English](README.md) | 中文

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的网关 compat 预设：一个提供 `dsh-llm-pi-ai` 可选服务 `llm-gateway-compat-presets` 的社区插件，内置**经实测**的第三方网关 `openai-completions` 兼容事实——那些 pi-ai 的 URL 检测学不到的东西。把提供方指向已知网关，方言事实自动生效——无需改核心、无需手写 `compat` 块。

这是**通用**的网关兼容层，不是某个端点的补丁：注册表可为任意主机名模式钉住九个 compat 开关的任意子集，内置集合是任何人都能凭一次探测结果扩展的数据。火山方舟只是第一个经核实的条目。

## 它解决什么问题

OpenAI 兼容网关在一小批协议事实上各说各话，而 pi-ai 一律从端点 URL 猜：系统角色（`system` 还是 `developer`）、推理方言、输出上限字段、回放规则。私有网关的 URL 什么也说明不了，所以经常猜错。出厂示例：**火山方舟彻底拒绝 `developer` 角色**，指向它的任何推理模型都会每个请求 400，直到角色事实被钉住——内置的 `*.volces.com` 预设干的就是这件事。其他任何网关都可以通过一行数据贡献得到同样待遇。

## 使用前提

本插件提供 `llm-gateway-compat-presets` 服务。它只在 `dsh-llm-pi-ai` **消费**该服务的 DeepSeek Harness 构建中生效——今天即 [Menger-8 fork](https://github.com/Menger-8/deepseek-harness)，上游则待 [Discussion #564](https://github.com/deepseek-ai/deepseek-harness/discussions/564) 落地。原版上游构建会忽略该服务，装上去没有任何效果。插件同样兼容未来任何内置同一缝隙的构建。

现在就用 fork：

```sh
git clone https://github.com/Menger-8/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

（fork 的出厂组合已经挂载了网关预设提供方，只有想自己组合预设集合时才需要独立包。）

## 安装

```sh
pnpm add @menger-8/dsh-gateway-presets
```

在你的 `cordis.yml`（或任意组合 patch 层）里与 pi-ai 适配器并排挂载：

```yaml
- id: gateway-presets
  name: '@menger-8/dsh-gateway-presets'
```

然后在 `llm-pi-ai:` settings 分节里照常声明模型的思考档位（`reasoningEfforts`）；端点事实由预设提供。完整教程见 [CONTRIBUTING](#contributing) 与 [DeepSeek Harness 文档](https://github.com/deepseek-ai/deepseek-harness)。

## 内置集合

内置集合刻意保持精简：每条条目都必须先经探测证实。欢迎贡献你拥有或使用的网关——见 [贡献](#contributing)。

| 主机名模式 | 事实 | 依据 |
|---|---|---|
| `*.volces.com` | `supportsDeveloperRole: false` | 火山方舟 OpenAI 兼容 coding 端点拒绝 `developer` 角色（仅接受 `system`/`assistant`/`user`/`tool`），而其推理模型在 OpenAI 方言下接受 `reasoning_effort`——检测本就猜对的部分——所以角色是 URL 猜错的唯一事实。2026-08-14 用 `tools/probe-gateway.ps1` 实测。 |

## 配置

```yaml
- id: gateway-presets
  name: '@menger-8/dsh-gateway-presets'
  config:
    presets:
      # Replaces the shipped entry for the same hostname pattern.
      '*.volces.com':
        supportsDeveloperRole: false
        supportsStore: true
      # Adds one for a private gateway.
      'gateway.example.com':
        thinkingFormat: deepseek
        supportsReasoningEffort: true
```

预设值携带与 profile `compat` 块相同的字段：`thinkingFormat`、`supportsReasoningEffort`、`supportsStore`、`supportsDeveloperRole`、`maxTokensField`、`requiresToolResultName`、`requiresAssistantAfterToolResult`、`requiresThinkingAsText`、`requiresReasoningContentOnAssistantMessages`。

## 服务缝隙

- `register(hostname, compat)` —— 为一个裸主机名或 `*.suffix` 模式（仅子域）注册一条预设。重复失败响亮；返回的 disposer 将其移除。
- `match(baseURL)` —— 匹配该端点的最具体预设：精确主机名胜过通配符，更长后缀胜过更短。
- `revision` —— 每次注册与销毁都会递增，消费方适配器据此做记忆化。

插件可改为 `ctx.provide(LLM_GATEWAY_COMPAT_PRESETS, registry)` 提供自己的注册表而不挂载本插件。预设只钉住 compat 事实——推理档位始终是各模型 `reasoningEfforts` 的能力。

## 贡献

预设是数据贡献。三步：

1. 对着网关跑探测：
   ```powershell
   powershell -File tools/probe-gateway.ps1 -BaseUrl https://<网关>/v1 -KeyRef <你的密钥名>
   ```
   （密钥须存在于 `$DSH_HOME/.credentials.yaml`；脚本绝不打印它）
2. 只保留探测证实的事实：被接受的档位成为提供档位；developer 角色请求 400 意味着 `supportsDeveloperRole: false`；OpenAI 方言被拒而 `thinking.type` 应答成功意味着 `thinkingFormat: deepseek`。
3. 把条目加进 `src/builtin.ts`、在注释里点名依据，然后提 PR。

探测输出模板同时回答了"这个网关到底支持什么"——把它贴进 PR 描述。

## 许可证

MIT
