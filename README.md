<p align="center">
  <a href="https://github.com/lliilliillliiilliii">
    <img src="./profile-hero.svg" alt="Yuka Wi" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/lliilliillliiilliii?tab=repositories">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./profile-card-1-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./profile-card-1-light.svg" />
      <img alt="CANVASFLOW - 把一句话，画成一张图。" src="./profile-card-1-dark.svg" width="31.5%" />
    </picture>
  </a>
  &nbsp;
  <a href="https://github.com/lliilliillliiilliii?tab=repositories">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./profile-card-2-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./profile-card-2-light.svg" />
      <img alt="KNOWGRAPH - 让资料，长成一张图谱。" src="./profile-card-2-dark.svg" width="31.5%" />
    </picture>
  </a>
  &nbsp;
  <a href="https://github.com/lliilliillliiilliii?tab=repositories">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./profile-card-3-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./profile-card-3-light.svg" />
      <img alt="SLIDECRAFT - 让静态文稿，重新可编辑。" src="./profile-card-3-dark.svg" width="31.5%" />
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/lliilliillliiilliii?tab=repositories"><strong>CANVASFLOW</strong></a> · <a href="https://github.com/lliilliillliiilliii?tab=repositories">项目详情</a> &nbsp;/&nbsp; <a href="https://github.com/lliilliillliiilliii?tab=repositories"><strong>KNOWGRAPH</strong></a> · <a href="https://github.com/lliilliillliiilliii?tab=repositories">项目详情</a> &nbsp;/&nbsp; <a href="https://github.com/lliilliillliiilliii?tab=repositories"><strong>SLIDECRAFT</strong></a> · <a href="https://github.com/lliilliillliiilliii?tab=repositories">项目详情</a>
</p>

<p align="center">
  <sub>Python · FastAPI · Vue 3 · React · TypeScript · Agent Skills</sub>
</p>

<br />

<p align="center">
  <a href="https://github.com/lliilliillliiilliii">
    <img src="./profile-contact.svg" alt="想聊聊，或者一起做点什么？" width="100%" />
  </a>
</p>
## 资产清单与维护

根目录下的 8 个 SVG 是 README 直接引用的静态资产，由 `src/svgs/` 中的模板与 `scripts/build-assets.mjs` 构建生成。`profile.manifest.json` 是资产路径、深色/浅色主题配对、尺寸、`aria-label` 以及 README 展示关系（链接、`alt`、宽度）的单一事实来源。修改资产时请同步更新模板与清单，避免 README、清单和 SVG 三者不一致。

### 清单约定

- `themes` 声明主题顺序与对应的 `prefers-color-scheme` 媒体查询，`defaultTheme` 指定回退主题（当前为 `dark`）。
- `hero` 与 `contact` 使用 `variants.default`；三张项目卡片必须同时提供 `variants.dark` 与 `variants.light`，且成对文件共享同一文件名主干。
- 每个变体声明工作区相对路径、正整数 `width` / `height`；校验时会与 SVG 根元素的 `viewBox`、尺寸和 `aria-label` 对照。
- 每个资产的 `readme` 记录锚点链接、替代文本与展示宽度；README 中出现的所有 `./*.svg` 引用也必须已在清单中声明。`readme.ignore: false` 显式声明该资产需要在 README 中展示；若某资产暂不在 README 展示，可设置 `"ignore": true` 并补充非空的 `ignoreReason`，校验器会跳过它的引用检查，同时拒绝 README 中残留的引用。
- 顶层 `svg` 策略声明 SVG 命名空间、期望 `role` 与必需根属性（默认 `xmlns`、`width`、`height`、`viewBox`、`role`、`aria-label`）。

### 资产校验

`scripts/lib/validate-svg.mjs` 提供 `validateSvgText()` 与 `validateSvgFile()`，校验 SVG 标签闭合、文件是否存在，以及必需属性、尺寸、`viewBox`、`role` 与 `aria-label` 是否与清单一致；`scripts/lib/errors.mjs` 统一定义错误码与 `WorkspaceError`，带位置的 issue 会格式化为 `[错误码] 字段 (文件:行:列): 说明`。

`scripts/lib/validate-readme.mjs` 提供 `parseReadmeReferences()` 与 `validateReadmeReferences()`：解析 README 中的 `<img>`、`<source>`、`<picture>` 与 `<a>` 标签并记录 `行:列` 位置，检查以下完整性规则：

- README 中每个 SVG 引用必须是规范的 `./` 相对路径，且已在清单中声明，否则报告 `ERR_README_ORPHAN` 并定位到具体行/列；
- 未标记 `readme.ignore` 的资产必须被 README 引用，且 `alt`、`width` 与锚点 `href` 与清单一致；
- 卡片资产必须成对出现：`<picture>` 内同时包含 `dark` 与 `light` 两个 `<source media="...">`，回退 `<img>` 指向 `defaultTheme`（当前为 `dark`），缺失或错配会报告 `ERR_THEME_PAIR_INCOMPLETE`；
- 标记 `readme.ignore: true` 的资产不应再出现在 README 中，残留引用会报告 `ERR_README_IGNORED_REFERENCE`。

`scripts/lib/validate-manifest.mjs` 提供 `validateThemePairing()` 与 `summarizeThemePairs()`，校验清单 `themes` 必须同时声明 `dark` 与 `light`、每张卡片都具备成对的暗色/亮色变体且共享同一文件名主干，并输出卡片主题配对摘要。

`scripts/validate-assets.mjs`（即 `npm run validate`）汇总清单结构、SVG 文件与 README 引用校验结果，逐条输出 `[错误码] 字段: 说明`（README 相关问题附带 `(README.md:行:列)`）。校验通过返回退出码 `0`，发现缺失或非法输入返回 `1`，命令行参数错误返回 `2`。可用参数：`--root <dir>`、`--manifest <file>`、`--no-readme`（跳过 README 引用与主题配对检查）、`--help`。

### SVG 源模板

根目录下的 8 个 SVG 由 `src/svgs/` 中的模板生成，不再手工维护：

- `src/svgs/theme.mjs` 提供字体栈、深色/浅色排版色板与 `buildSvgDocument()`，并校验尺寸、`viewBox` 与 `aria-label` 等模板入参。
- `src/svgs/cards.mjs` 中的 `CARD_PROJECTS` 是项目卡片的单一事实来源（序号、标题、标语、描述文案、渐变配色与插画函数），`renderCard()` 统一输出 `dark` / `light` 两个变体。
- `src/svgs/hero.mjs` 与 `src/svgs/contact.mjs` 分别输出横幅与联系卡片。
- `src/svgs/index.mjs` 导出 `ASSET_DEFINITIONS`（输出文件名与期望尺寸/无障碍标签）与 `renderAllAssets()`。

`scripts/build-assets.mjs` 会渲染所有模板，调用 `scripts/lib/svg.mjs` 的 `validateSvgDocument()` 校验根元素属性、标签闭合与尺寸/`viewBox`/`role`/`aria-label` 一致性，然后写回根目录并保持现有文件名不变。

### 维护命令

需要 Node.js 20 或更高版本，无需安装第三方依赖：

```bash
npm run build        # 从 src/svgs/ 重新生成根目录的 8 个 SVG 并校验输出
npm run build:check  # 只校验根目录 SVG 是否与模板一致，不写入文件
npm run validate     # 校验清单结构、SVG 文件/属性/XML、README 引用与暗色/亮色主题配对（scripts/validate-assets.mjs）
npm test             # 运行单元测试
npm run check        # 依次执行 validate、build:check 与 test
```

修改视觉样式或文案时，先编辑 `src/svgs/` 下对应模板，再运行 `npm run build` 更新根目录 SVG，最后执行 `npm run check`。新增或替换卡片时，先更新清单中的 `order`、项目文案与变体路径，并在 `src/svgs/cards.mjs` 的 `CARD_PROJECTS` 中加入同序号条目，再运行 `npm run build` 与 `npm run check`。
