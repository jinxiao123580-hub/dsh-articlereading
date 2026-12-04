# DSH Article Reading · 论文阅读模式

在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 中，用 **左侧 AI + 右侧 PDF** 阅读论文。

这是基于 [Cite Lens](https://github.com/adithyanraj03/dsh-cite-lens) 扩展的社区项目，保留原作者与许可证。不是 DeepSeek 官方插件。当前为 **0.4.0-beta.2 预发布版**。

[English](README.en.md) · [安装包](https://github.com/jinxiao123580-hub/dsh-articlereading/releases) · [验证范围](docs/VALIDATION.md) · [上游与许可证](THIRD_PARTY_NOTICES.md)

## 功能

| 功能 | 使用方式 |
| --- | --- |
| 论文阅读模式 | 新建会话，在模式下拉列表选择“论文阅读” |
| 导入 PDF | 点“导入论文”，或在该模式中拖入/粘贴 PDF 文件，自动打开右侧阅读器 |
| 选文提问 | 选中文字，点“引用 / 提问 / 解释 / 核对”，追加到当前草稿，确认后发送 |
| 出处回跳 | 点击回答中的 `[paper.pdf p.4 "exact words"]`，跳到原文并高亮；没有命中会提示 |
| 点击选图 / 拖框 | 开启“选图”，点击嵌入图片，或拖框选取矢量图、复合图；可将真实 PNG 和来源页码加入问题 |
| 全文预翻译 | 导入后分批逐句预翻译，显示进度；最多两个并发请求，可暂停和继续 |
| 持久翻译缓存 | 按默认模型、论文内容和翻译版本保存，下次打开复用；精译选文也会缓存 |
| 按需 OCR | 确认后将当前页或所选图片发到 MinerU 轻量通道，不自动上传整份 PDF |

短划词优先显示**所在句的缓存译文**，不是词典级逐词对齐。需要只翻译短选区时，点“精译选文”，其结果之后也会复用。

## 安装

要求：使用当前版本的官方 DSH Desktop。开发及本机入口验证使用 **0.2.2-rc.5**；更高版本仍需自行核对兼容性。源码构建需要 Node.js 22.13+。

1. 从 [Releases](https://github.com/jinxiao123580-hub/dsh-articlereading/releases) 下载 `dsh-articlereading-0.4.0-beta.2.tgz`。
2. DSH → 插件 → 添加插件的下拉菜单 → 安装第三方插件，填写下载文件的绝对路径；也可以使用 `file:` 路径。
3. 安装后启用其中的阅读器和 Agent 预设组件，**完整退出并重新打开 DSH**。
4. 新建会话，将“标准模式”切换为“论文阅读”，导入 PDF。

安装包已包含 `lib/client.js` 和 PDF.js worker，使用者不需要运行构建命令，也不需要填写额外的翻译 API Key。翻译调用 DSH 中配置的默认模型。

请避免同时启用本插件与上游 `dsh-cite-lens`：两者都接管 PDF 预览并注册 `/cite-links`。独立包名用于明确区分维护版本，不表示两者可以叠加启用。

## 数据与模型调用

- PDF 在本机渲染。导入的 PDF、提取的正文、页码与译文缓存保存在本机插件数据目录。
- 默认数据目录为 `${DSH_HOME}/storages/dsh-articlereading/`；未设置 `DSH_HOME` 时使用 `~/.dsh/storages/dsh-articlereading/`。可通过阅读器组件的 `stateFile` 配置指定其他目录；其所在目录也用于论文与译文缓存。
- **首次全文预翻译会将提取的正文分批发给 DSH 默认模型，产生相应模型用量。** 提问会向该模型提供当前导入论文的正文资料，图片提问还会附上所选图片。请按所配置模型提供方的数据政策使用。
- 命中缓存的划词翻译不再次调用翻译模型；切换默认模型会使用该模型的独立缓存。
- 只有确认 OCR 时才将页面/裁图传给 MinerU。该通道的免费条件、限频和可用性由服务方决定。
- 该模式只新增问答 persona，没有额外启用文件系统、终端或网络搜索工具。插件本身仍是运行在宿主权限下的第三方代码。

## 当前边界

- 支持 40 MB 内 PDF；预翻译上限为 300 页、120 万字。长文问答上下文最多提供前 12 万字，超出部分会标明，不作为已经读过的证据。
- 扫描页没有原生文字时，不会伪称“全文已译”；需按需 OCR。OCR 的段落坐标不可靠，因此只保证来源页码，复杂公式/表格仍需核对。
- 图片自动边界识别适用于常见嵌入图片；完整流程图、曲线图和多个子图可以拖框截取。
- 缓存句子翻译并非精确词语对齐，引用链接也不能替代检查模型引文是否真实。
- 本机兼容版已在官方 Desktop 完成真实模型验收：612/612 句预翻译完成，完整退出重启后缓存保留且划词命中；另一篇论文导入、自动预翻译，以及点击 AI 出处跳页并高亮原句也已验证。公开包的独立命名和便携存储路径仍未单独安装实测。详情见 [验证记录](docs/VALIDATION.md)。

## 开发

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run check:package
npm pack --ignore-scripts
```

编辑 `src/` 后重新构建 `lib/client.js`。React 由 DSH 提供；构建工具和 PDF.js 是开发依赖，安装包没有额外的运行时 npm 依赖。测试使用合成内容，不附带论文、聊天历史、密钥或本机缓存。

欢迎通过 [Issues](https://github.com/jinxiao123580-hub/dsh-articlereading/issues) 和 PR 反馈。请附 DSH 版本、复现步骤和经过脱敏的错误，不要上传私密论文或配置文件。
