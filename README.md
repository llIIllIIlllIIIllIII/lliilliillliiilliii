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
- 每个资产的 `readme` 记录锚点链接、替代文本与展示宽度；README 中出现的所有 `./*.svg` 引用也必须已在清单中声明。

### 维护命令

需要 Node.js 20 或更高版本，无需安装第三方依赖：

```bash
npm run validate   # 校验清单结构、SVG 元数据与 README 引用关系
npm test           # 运行单元测试
npm run check      # 依次执行 validate 与 test
```

新增或替换卡片时，先更新清单中的 `order`、项目文案与变体路径，再按同一命名规则放置 `profile-card-<order>-dark.svg` / `profile-card-<order>-light.svg`，最后运行 `npm run check`。
