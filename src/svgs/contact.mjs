import { buildSvgDocument, FONT_SANS, FONT_SERIF } from './theme.mjs';

export const CONTACT_DIMENSIONS = Object.freeze({ width: 900, height: 128 });
export const CONTACT_ARIA_LABEL = 'Contact Yuka Wi';

const CONTACT_BODY = `
  <rect x="0.75" y="0.75" width="898.5" height="126.5" rx="16" fill="#e7ebf3" stroke="#d2dae8" stroke-width="1.2"/>

  <!-- 左侧来信邀约 -->
  <text x="48" y="46" fill="#6f7b94" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" letter-spacing="1.8">SAY HELLO · 来信</text>
  <text x="48" y="82" fill="#181e2c" font-family="${FONT_SANS}" font-size="21.5" font-weight="700">想聊聊，或者一起做点什么？</text>

  <!-- 中部极简平滑波浪装饰线 -->
  <path d="M 474 74 C 494 26, 518 26, 534 66 C 550 106, 574 100, 594 44" fill="none" stroke="#8d99b3" stroke-width="1.6" stroke-linecap="round"/>

  <!-- 右侧邮箱与斜体署名 -->
  <text x="852" y="61" text-anchor="end" fill="#1d2538" font-family="${FONT_SANS}" font-size="14.5" font-weight="600">llIIllIIlllIIIllIII →</text>
  <text x="852" y="87" text-anchor="end" fill="#67728a" font-family="${FONT_SERIF}" font-style="italic" font-size="12.5">Thanks for stopping by.</text>`;

/**
 * Renders the contact footer SVG document.
 */
export function renderContact() {
  const { width, height } = CONTACT_DIMENSIONS;

  return buildSvgDocument({
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    ariaLabel: CONTACT_ARIA_LABEL,
    body: CONTACT_BODY,
  });
}
