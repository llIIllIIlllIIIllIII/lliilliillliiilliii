import {
  buildSvgDocument,
  assertNonEmptyString,
  CARD_DIMENSIONS,
  CARD_FRAME_TOKENS,
  FONT_MONO,
  FONT_SANS,
  escapeXmlText,
} from './theme.mjs';

function renderCanvasIllustration() {
  return `
    <!-- 柔和手绘白弧线 -->
    <path d="M180 12 C228 18, 250 76, 212 96 C192 106, 232 132, 286 112" fill="none" stroke="#f7eee6" stroke-width="1.5" opacity="0.34"/>
    <!-- 后层倾斜画布卡 -->
    <g transform="translate(22, 18) rotate(-3)">
      <rect width="174" height="106" rx="8" fill="#fbfaf7" opacity="0.96"/>
      <rect x="14" y="14" width="62" height="8" rx="3" fill="#4f4842" opacity="0.78"/>
      <rect x="14" y="30" width="144" height="60" rx="5" fill="#f1ece6"/>
      <rect x="22" y="38" width="56" height="20" rx="3" fill="#d9e5f5"/>
      <rect x="86" y="38" width="64" height="20" rx="3" fill="#f3dcc7"/>
      <rect x="22" y="64" width="128" height="18" rx="3" fill="#e1ece5"/>
    </g>
    <!-- 前层主画布窗口 -->
    <g transform="translate(56, 44) rotate(1.2)">
      <rect width="206" height="114" rx="8" fill="#ffffff"/>
      <rect x="0" y="0" width="206" height="17" rx="8" fill="#f4f2ee"/>
      <circle cx="11" cy="8.5" r="2.3" fill="#e07c70"/>
      <circle cx="19" cy="8.5" r="2.3" fill="#e5bb63"/>
      <circle cx="27" cy="8.5" r="2.3" fill="#77bf89"/>
      <!-- 左侧图层栏 -->
      <rect x="8" y="24" width="38" height="82" rx="4" fill="#f7f6f3"/>
      <rect x="13" y="31" width="26" height="5" rx="2" fill="#c7bfb6"/>
      <rect x="13" y="42" width="22" height="5" rx="2" fill="#ddd7cf"/>
      <rect x="13" y="53" width="28" height="5" rx="2" fill="#ddd7cf"/>
      <rect x="13" y="64" width="20" height="5" rx="2" fill="#ddd7cf"/>
      <!-- 中央图纸网格 -->
      <rect x="52" y="24" width="110" height="82" rx="4" fill="#fcfbf8" stroke="#e4dfd7" stroke-width="1"/>
      <rect x="60" y="32" width="44" height="32" rx="3" fill="#efe2d4" stroke="#b99374" stroke-width="1"/>
      <rect x="108" y="32" width="46" height="32" rx="3" fill="#e4ecf5" stroke="#85a2c4" stroke-width="1"/>
      <rect x="60" y="68" width="94" height="30" rx="3" fill="#ebf2ec" stroke="#80a88d" stroke-width="1"/>
      <!-- 右侧属性栏 -->
      <rect x="168" y="24" width="30" height="82" rx="4" fill="#f7f6f3"/>
      <rect x="173" y="32" width="20" height="10" rx="2" fill="#e0d6cb"/>
      <rect x="173" y="48" width="20" height="16" rx="2" fill="#d9e4f2"/>
      <rect x="173" y="70" width="20" height="16" rx="2" fill="#e7efe9"/>
    </g>
    <!-- 左下暗色胶囊徽章 -->
    <g transform="translate(12, 144)">
      <rect width="74" height="20" rx="10" fill="#231c17" opacity="0.88"/>
      <text x="37" y="13.5" text-anchor="middle" fill="#f4eee8" font-family="${FONT_MONO}" font-size="8.5" font-weight="600" letter-spacing="0.6">4 CANVASES</text>
    </g>`;
}

function renderGraphIllustration() {
  return `
    <!-- 背景手绘装饰曲线 -->
    <path d="M-8 140 C40 96, 130 165, 292 84" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.22"/>
    <!-- 后层卡片 -->
    <g transform="translate(18, 22) rotate(-2.5)">
      <rect width="176" height="114" rx="8" fill="#f7f7fb" opacity="0.95"/>
      <rect x="10" y="10" width="44" height="6" rx="2.5" fill="#c5c9dc"/>
      <rect x="10" y="24" width="38" height="78" rx="4" fill="#eceef7"/>
      <rect x="15" y="31" width="26" height="4" rx="2" fill="#9ea6c4"/>
      <rect x="15" y="40" width="22" height="4" rx="2" fill="#bcc2da"/>
      <rect x="15" y="49" width="28" height="4" rx="2" fill="#bcc2da"/>
      <line x1="80" y1="44" x2="118" y2="58" stroke="#9aa3c2" stroke-width="1.1"/>
      <line x1="118" y1="58" x2="150" y2="38" stroke="#9aa3c2" stroke-width="1.1"/>
      <circle cx="80" cy="44" r="5" fill="#7882cc"/>
      <circle cx="118" cy="58" r="6" fill="#5e68b8"/>
      <circle cx="150" cy="38" r="4.5" fill="#d98c72"/>
    </g>
    <!-- 前层知识图谱窗口 -->
    <g transform="translate(68, 44) rotate(1.5)">
      <rect width="194" height="118" rx="8" fill="#ffffff"/>
      <rect x="0" y="0" width="194" height="18" rx="8" fill="#f0f1f8"/>
      <circle cx="12" cy="9" r="2.5" fill="#e5867d"/>
      <circle cx="21" cy="9" r="2.5" fill="#e7bd6d"/>
      <circle cx="30" cy="9" r="2.5" fill="#7ac48f"/>
      <line x1="42" y1="50" x2="96" y2="66" stroke="#8a96be" stroke-width="1.3"/>
      <line x1="96" y1="66" x2="146" y2="42" stroke="#8a96be" stroke-width="1.3"/>
      <line x1="96" y1="66" x2="156" y2="86" stroke="#8a96be" stroke-width="1.3"/>
      <line x1="96" y1="66" x2="60" y2="96" stroke="#8a96be" stroke-width="1.3"/>
      <line x1="42" y1="50" x2="60" y2="96" stroke="#c7cee3" stroke-width="1"/>
      <line x1="146" y1="42" x2="156" y2="86" stroke="#c7cee3" stroke-width="1"/>
      <circle cx="42" cy="50" r="7" fill="#7c8ce0"/>
      <circle cx="96" cy="66" r="10" fill="#5865c4"/>
      <circle cx="146" cy="42" r="6.5" fill="#e08968"/>
      <circle cx="60" cy="96" r="6.5" fill="#5ba88b"/>
      <circle cx="156" cy="86" r="7" fill="#a87fd4"/>
      <circle cx="120" cy="98" r="4.5" fill="#e2b45a"/>
    </g>
    <!-- 右上角暗色胶囊徽章 -->
    <g transform="translate(175.6, 12)">
      <rect width="96.4" height="20" rx="10" fill="#1b1c24" opacity="0.88"/>
      <text x="48.2" y="13.5" text-anchor="middle" fill="#e9ebf5" font-family="${FONT_MONO}" font-size="8.5" font-weight="600" letter-spacing="0.6">SCHEMA → GRAPH</text>
    </g>`;
}

function renderSlidesIllustration() {
  return `
    <path d="M-10 38 C85 96, 175 18, 294 128" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.22"/>
    <!-- 后层页面 -->
    <g transform="translate(18, 20) rotate(-1.8)">
      <rect width="196" height="120" rx="8" fill="#f4f6f5" opacity="0.95"/>
      <rect x="0" y="0" width="196" height="22" rx="8" fill="#1e3c5c"/>
      <rect x="12" y="8" width="70" height="6" rx="2.5" fill="#e2effa" opacity="0.9"/>
      <rect x="12" y="32" width="54" height="36" rx="4" fill="#d7e8e0"/>
      <rect x="72" y="32" width="54" height="36" rx="4" fill="#f3dfc8"/>
      <rect x="132" y="32" width="52" height="36" rx="4" fill="#d8e3f5"/>
      <rect x="12" y="76" width="172" height="32" rx="4" fill="#e8ecea"/>
    </g>
    <!-- 前层可编辑幻灯片/图层框 -->
    <g transform="translate(56, 44) rotate(1.4)">
      <rect width="208" height="118" rx="8" fill="#ffffff"/>
      <rect x="0" y="0" width="208" height="24" rx="8" fill="#23486e"/>
      <rect x="12" y="9" width="84" height="6" rx="2.5" fill="#ffffff" opacity="0.92"/>
      <rect x="148" y="7" width="46" height="10" rx="5" fill="#f2b866"/>
      <rect x="12" y="34" width="86" height="44" rx="5" fill="#f6efe6" stroke="#d99757" stroke-width="1.1" stroke-dasharray="3 2"/>
      <rect x="18" y="42" width="52" height="6" rx="2" fill="#4f5f70"/>
      <rect x="18" y="53" width="68" height="4.5" rx="2" fill="#99a6b3"/>
      <rect x="18" y="62" width="58" height="4.5" rx="2" fill="#b4bfc9"/>
      <rect x="106" y="34" width="90" height="44" rx="5" fill="#edf4f1" stroke="#538a76" stroke-width="1.1"/>
      <rect x="114" y="43" width="20" height="26" rx="3" fill="#639e88"/>
      <rect x="140" y="49" width="20" height="20" rx="3" fill="#e59c6c"/>
      <rect x="166" y="39" width="20" height="30" rx="3" fill="#6e86c4"/>
      <rect x="12" y="86" width="184" height="20" rx="4" fill="#f2f4f7"/>
      <rect x="20" y="93" width="112" height="5" rx="2" fill="#a2aebc"/>
    </g>
    <!-- 左上 & 右下双胶囊角标 -->
    <g transform="translate(12, 12)">
      <rect width="50" height="19" rx="9.5" fill="#17221e" opacity="0.86"/>
      <text x="25" y="13" text-anchor="middle" fill="#e5f2ec" font-family="${FONT_MONO}" font-size="8" font-weight="600">LAYER</text>
    </g>
    <g transform="translate(206, 144)">
      <rect width="66" height="20" rx="10" fill="#17221e" opacity="0.9"/>
      <text x="33" y="13.5" text-anchor="middle" fill="#e5f2ec" font-family="${FONT_MONO}" font-size="8.5" font-weight="600" letter-spacing="0.6">EDITABLE</text>
    </g>`;
}

/**
 * Source-of-truth catalog for the three project cards.
 */
export const CARD_PROJECTS = Object.freeze([
  Object.freeze({
    order: 1,
    title: 'CANVASFLOW',
    tagline: '把一句话，画成一张图。',
    lines: Object.freeze(['图表、结构、原型、自由画布。', '圈出哪里，就只改哪里。']),
    accent: Object.freeze(['#566b96', '#415278']),
    illustration: renderCanvasIllustration,
  }),
  Object.freeze({
    order: 2,
    title: 'KNOWGRAPH',
    tagline: '让资料，长成一张图谱。',
    lines: Object.freeze(['先定义知识，再构建图谱；', '每个回答都能追溯到原文。']),
    accent: Object.freeze(['#6d5d8c', '#544670']),
    illustration: renderGraphIllustration,
  }),
  Object.freeze({
    order: 3,
    title: 'SLIDECRAFT',
    tagline: '让静态文稿，重新可编辑。',
    lines: Object.freeze(['文字回到文本框，图标各归其位。', '轻量开源可视化工作流工具。']),
    accent: Object.freeze(['#46737a', '#355a61']),
    illustration: renderSlidesIllustration,
  }),
]);

export function getCardProject(order) {
  const project = CARD_PROJECTS.find((entry) => entry.order === order);

  if (!project) {
    throw new RangeError(`Unknown card order: ${order}`);
  }

  return project;
}

/**
 * Renders one project card variant (`dark` or `light`) as a complete SVG document.
 */
export function renderCard({ project, theme }) {
  if (!project || typeof project !== 'object' || !project.illustration) {
    throw new TypeError('A card project definition is required');
  }

  const tokens = CARD_FRAME_TOKENS[theme];

  if (!tokens) {
    throw new RangeError(`Unsupported card theme: ${theme}`);
  }

  const orderLabel = String(project.order).padStart(2, '0');
  const accentId = `cardAccent_${project.order}_${theme}`;
  const clipId = `cardThumbClip_${project.order}_${theme}`;
  const ariaLabel = assertNonEmptyString(project.title, 'Card title');
  const { width, height } = CARD_DIMENSIONS;
  const illustration = project.illustration();

  const body = `
  <defs>
    <linearGradient id="${accentId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${project.accent[0]}"/>
      <stop offset="100%" stop-color="${project.accent[1]}"/>
    </linearGradient>
    <clipPath id="${clipId}">
      <rect x="0" y="0" width="${width}" height="176" rx="14"/>
    </clipPath>
  </defs>

  <!-- 顶部圆角插画缩略区 -->
  <g clip-path="url(#${clipId})">
    <rect x="0" y="0" width="${width}" height="176" rx="14" fill="url(#${accentId})"/>
${illustration}
  </g>
  <rect x="0.5" y="0.5" width="${width - 1}" height="175" rx="14" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="1"/>

  <!-- 底部无边框极简排版区 -->
  <line x1="2" y1="194" x2="${width - 2}" y2="194" stroke="${tokens.divider}" stroke-width="1"/>
  <text x="2" y="218" fill="${tokens.meta}" font-family="${FONT_MONO}" font-size="10.5" font-weight="500" letter-spacing="1.4">${orderLabel} · ${escapeXmlText(project.title)}</text>
  <text x="2" y="248" fill="${tokens.title}" font-family="${FONT_SANS}" font-size="17" font-weight="700">${escapeXmlText(project.tagline)}</text>
  <text x="2" y="274" fill="${tokens.body}" font-family="${FONT_SANS}" font-size="12.5">${escapeXmlText(project.lines[0])}</text>
  <text x="2" y="296" fill="${tokens.body}" font-family="${FONT_SANS}" font-size="12.5">${escapeXmlText(project.lines[1])}</text>`;

  return buildSvgDocument({
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    ariaLabel,
    body,
  });
}
