import { buildSvgDocument, FONT_SANS, FONT_SERIF } from './theme.mjs';

export const HERO_DIMENSIONS = Object.freeze({ width: 900, height: 310 });
export const HERO_ARIA_LABEL = 'Yuka Wi GitHub Profile Hero';

const HERO_BODY = `
  <defs>
    <linearGradient id="heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#151927"/>
      <stop offset="52%" stop-color="#111521"/>
      <stop offset="100%" stop-color="#0d1019"/>
    </linearGradient>
    <linearGradient id="bentoFadeL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#111521" stop-opacity="1"/>
      <stop offset="28%" stop-color="#111521" stop-opacity="0.92"/>
      <stop offset="62%" stop-color="#111521" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#111521" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="bentoFadeV" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#111521" stop-opacity="0.55"/>
      <stop offset="18%" stop-color="#111521" stop-opacity="0"/>
      <stop offset="82%" stop-color="#111521" stop-opacity="0"/>
      <stop offset="100%" stop-color="#111521" stop-opacity="0.65"/>
    </linearGradient>
    <clipPath id="heroClip">
      <rect x="0.5" y="0.5" width="899" height="309" rx="16"/>
    </clipPath>
  </defs>

  <g clip-path="url(#heroClip)">
    <rect width="900" height="310" fill="url(#heroBg)"/>

    <!-- 右侧斜切 Bento 拼贴画廊 -->
    <g opacity="0.92" transform="translate(536, -34) rotate(-8)">
      <g transform="translate(0,0)">
        <rect width="92" height="86" rx="10" fill="#f2f1ec" opacity="0.93"/>
        <rect x="10" y="12" width="32" height="14" rx="4" fill="#d9e4f5"/>
        <rect x="50" y="12" width="32" height="14" rx="4" fill="#f5dfcf"/>
        <rect x="10" y="34" width="72" height="18" rx="4" fill="#e5e8ef"/>
        <rect x="10" y="59" width="22" height="14" rx="4" fill="#d6ece1"/>
        <rect x="38" y="59" width="44" height="14" rx="4" fill="#ebe5f7"/>
        <path d="M42 19 L50 19 M26 26 L26 34 M66 26 L66 34" stroke="#8a96a8" stroke-width="1.2"/>
      </g>
      <g transform="translate(102,0)">
        <rect width="92" height="86" rx="10" fill="#8470ad" opacity="0.88"/>
        <path d="M16 56 C28 18, 42 18, 50 48 C58 76, 70 68, 78 28" fill="none" stroke="#e9e7f4" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      </g>
      <g transform="translate(204,0)">
        <rect width="92" height="86" rx="10" fill="#f6f5f0" opacity="0.95"/>
        <rect x="8" y="9" width="76" height="12" rx="3" fill="#2b3f5c" opacity="0.85"/>
        <rect x="8" y="26" width="23" height="24" rx="3" fill="#e8c28d"/>
        <rect x="35" y="26" width="23" height="24" rx="3" fill="#b4d2e8"/>
        <rect x="62" y="26" width="22" height="24" rx="3" fill="#b9dcc9"/>
        <rect x="8" y="56" width="46" height="6" rx="2" fill="#cfd5de"/>
        <rect x="8" y="66" width="72" height="10" rx="3" fill="#e6e9ef"/>
      </g>
      <g transform="translate(306,0)">
        <rect width="92" height="86" rx="10" fill="#6883ba" opacity="0.9"/>
        <path d="M14 58 C32 22, 54 68, 78 26" fill="none" stroke="#faeee6" stroke-width="2.1" stroke-linecap="round" opacity="0.82"/>
      </g>
      <g transform="translate(0,96)">
        <rect width="92" height="86" rx="10" fill="#f4f3ee" opacity="0.94"/>
        <line x1="24" y1="26" x2="54" y2="38" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="72" y2="20" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="34" y2="64" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="72" y2="64" stroke="#9aa5b5" stroke-width="1.2"/>
        <circle cx="24" cy="26" r="6" fill="#7c8ce0"/>
        <circle cx="54" cy="38" r="8" fill="#5b6abf"/>
        <circle cx="72" cy="20" r="5" fill="#e08f6e"/>
        <circle cx="34" cy="64" r="5.5" fill="#5da68a"/>
        <circle cx="72" cy="64" r="5" fill="#b088d6"/>
      </g>
      <g transform="translate(102,96)">
        <rect width="92" height="86" rx="10" fill="#558b94" opacity="0.88"/>
        <rect x="16" y="20" width="60" height="8" rx="4" fill="#d9ebe3" opacity="0.35"/>
        <rect x="16" y="36" width="40" height="6" rx="3" fill="#d9ebe3" opacity="0.25"/>
        <circle cx="68" cy="62" r="10" fill="#d9ebe3" opacity="0.2"/>
      </g>
      <g transform="translate(204,96)">
        <rect width="92" height="86" rx="10" fill="#72829e" opacity="0.9"/>
        <path d="M52 16 C28 24, 28 42, 48 48 C68 54, 68 72, 36 76" fill="none" stroke="#f7eee7" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      </g>
      <g transform="translate(306,96)">
        <rect width="92" height="86" rx="10" fill="#efeee9" opacity="0.92"/>
        <rect x="12" y="14" width="38" height="7" rx="2.5" fill="#4f5a6b" opacity="0.7"/>
        <rect x="12" y="28" width="68" height="5" rx="2" fill="#aeb7c4"/>
        <rect x="12" y="38" width="56" height="5" rx="2" fill="#c5ccd6"/>
        <rect x="12" y="52" width="30" height="20" rx="4" fill="#dce8f5"/>
        <rect x="48" y="52" width="32" height="20" rx="4" fill="#f2dfd4"/>
      </g>
      <g transform="translate(0,192)">
        <rect width="92" height="86" rx="10" fill="#f2f1ec" opacity="0.93"/>
        <rect x="10" y="12" width="32" height="14" rx="4" fill="#d9e4f5"/>
        <rect x="50" y="12" width="32" height="14" rx="4" fill="#f5dfcf"/>
        <rect x="10" y="34" width="72" height="18" rx="4" fill="#e5e8ef"/>
        <rect x="10" y="59" width="22" height="14" rx="4" fill="#d6ece1"/>
        <rect x="38" y="59" width="44" height="14" rx="4" fill="#ebe5f7"/>
        <path d="M42 19 L50 19 M26 26 L26 34 M66 26 L66 34" stroke="#8a96a8" stroke-width="1.2"/>
      </g>
      <g transform="translate(102,192)">
        <rect width="92" height="86" rx="10" fill="#8470ad" opacity="0.88"/>
        <path d="M16 56 C28 18, 42 18, 50 48 C58 76, 70 68, 78 28" fill="none" stroke="#e9e7f4" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      </g>
      <g transform="translate(204,192)">
        <rect width="92" height="86" rx="10" fill="#f6f5f0" opacity="0.95"/>
        <rect x="8" y="9" width="76" height="12" rx="3" fill="#2b3f5c" opacity="0.85"/>
        <rect x="8" y="26" width="23" height="24" rx="3" fill="#e8c28d"/>
        <rect x="35" y="26" width="23" height="24" rx="3" fill="#b4d2e8"/>
        <rect x="62" y="26" width="22" height="24" rx="3" fill="#b9dcc9"/>
        <rect x="8" y="56" width="46" height="6" rx="2" fill="#cfd5de"/>
        <rect x="8" y="66" width="72" height="10" rx="3" fill="#e6e9ef"/>
      </g>
      <g transform="translate(306,192)">
        <rect width="92" height="86" rx="10" fill="#6883ba" opacity="0.9"/>
        <path d="M14 58 C32 22, 54 68, 78 26" fill="none" stroke="#faeee6" stroke-width="2.1" stroke-linecap="round" opacity="0.82"/>
      </g>
      <g transform="translate(0,288)">
        <rect width="92" height="86" rx="10" fill="#f4f3ee" opacity="0.94"/>
        <line x1="24" y1="26" x2="54" y2="38" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="72" y2="20" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="34" y2="64" stroke="#9aa5b5" stroke-width="1.2"/>
        <line x1="54" y1="38" x2="72" y2="64" stroke="#9aa5b5" stroke-width="1.2"/>
        <circle cx="24" cy="26" r="6" fill="#7c8ce0"/>
        <circle cx="54" cy="38" r="8" fill="#5b6abf"/>
        <circle cx="72" cy="20" r="5" fill="#e08f6e"/>
        <circle cx="34" cy="64" r="5.5" fill="#5da68a"/>
        <circle cx="72" cy="64" r="5" fill="#b088d6"/>
      </g>
      <g transform="translate(102,288)">
        <rect width="92" height="86" rx="10" fill="#558b94" opacity="0.88"/>
        <rect x="16" y="20" width="60" height="8" rx="4" fill="#d9ebe3" opacity="0.35"/>
        <rect x="16" y="36" width="40" height="6" rx="3" fill="#d9ebe3" opacity="0.25"/>
        <circle cx="68" cy="62" r="10" fill="#d9ebe3" opacity="0.2"/>
      </g>
      <g transform="translate(204,288)">
        <rect width="92" height="86" rx="10" fill="#72829e" opacity="0.9"/>
        <path d="M52 16 C28 24, 28 42, 48 48 C68 54, 68 72, 36 76" fill="none" stroke="#f7eee7" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      </g>
      <g transform="translate(306,288)">
        <rect width="92" height="86" rx="10" fill="#efeee9" opacity="0.92"/>
        <rect x="12" y="14" width="38" height="7" rx="2.5" fill="#4f5a6b" opacity="0.7"/>
        <rect x="12" y="28" width="68" height="5" rx="2" fill="#aeb7c4"/>
        <rect x="12" y="38" width="56" height="5" rx="2" fill="#c5ccd6"/>
        <rect x="12" y="52" width="30" height="20" rx="4" fill="#dce8f5"/>
        <rect x="48" y="52" width="32" height="20" rx="4" fill="#f2dfd4"/>
      </g>
    </g>

    <!-- 左侧与上下边缘平滑暗角融合遮罩 -->
    <rect x="465" y="0" width="435" height="310" fill="url(#bentoFadeL)"/>
    <rect x="465" y="0" width="435" height="310" fill="url(#bentoFadeV)"/>
    <rect x="0" y="0" width="480" height="310" fill="url(#heroBg)" opacity="0.94"/>
    <rect x="460" y="0" width="120" height="310" fill="url(#bentoFadeL)"/>

    <!-- 左侧精排文案区 -->
    <text x="52" y="72" fill="#8e9ab8" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" letter-spacing="1.6">YUKA WI · LLIILLIILLLIIILLIII</text>

    <text x="52" y="120" fill="#eff3fb" font-family="${FONT_SANS}" font-size="27" font-weight="700" letter-spacing="0.3">静态内容不该永远静态，</text>
    <text x="52" y="158" fill="#eff3fb" font-family="${FONT_SANS}" font-size="27" font-weight="700" letter-spacing="0.3">知识也不该只停留在文本里。</text>

    <text x="52" y="202" fill="#9aa6c2" font-family="${FONT_SANS}" font-size="13.5" font-weight="400">软件工程在读，专注开源效率工具与可视化工作流。</text>
    <text x="52" y="225" fill="#9aa6c2" font-family="${FONT_SANS}" font-size="13.5" font-weight="400">偏爱清晰交互、本地优先与可复用的小组件。</text>

    <line x1="52" y1="262" x2="66" y2="262" stroke="#6d7896" stroke-width="1.1" opacity="0.8"/>
    <text x="74" y="266" fill="#6d7896" font-family="${FONT_SERIF}" font-style="italic" font-size="13">Notes from a small desk, in three projects.</text>
  </g>

  <rect x="0.75" y="0.75" width="898.5" height="308.5" rx="16" fill="none" stroke="#262e45" stroke-width="1.2"/>`;

/**
 * Renders the hero banner SVG document.
 */
export function renderHero() {
  const { width, height } = HERO_DIMENSIONS;

  return buildSvgDocument({
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    ariaLabel: HERO_ARIA_LABEL,
    body: HERO_BODY,
  });
}
