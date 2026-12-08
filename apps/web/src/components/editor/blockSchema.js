import { normalizeNfc } from '../../services/auth';

export const BLOCK_SIZE_PRESETS = ['S', 'M', 'L', 'XL', 'XXL'];

export const BLOCK_COLOR_PRESETS = [
  {
    key: 'default',
    label: 'Default',
    darkHex: '#f8fafc',
    lightHex: '#0f172a',
    swatchDark: '#f8fafc',
    swatchLight: '#0f172a',
  },
  {
    key: 'amber',
    label: 'Amber',
    darkHex: '#fbbf24',
    lightHex: '#b45309',
    swatchDark: '#fbbf24',
    swatchLight: '#d97706',
  },
  {
    key: 'sky',
    label: 'Sky',
    darkHex: '#38bdf8',
    lightHex: '#0369a1',
    swatchDark: '#38bdf8',
    swatchLight: '#0284c7',
  },
  {
    key: 'emerald',
    label: 'Emerald',
    darkHex: '#34d399',
    lightHex: '#047857',
    swatchDark: '#34d399',
    swatchLight: '#059669',
  },
  {
    key: 'rose',
    label: 'Rose',
    darkHex: '#fb7185',
    lightHex: '#be123c',
    swatchDark: '#fb7185',
    swatchLight: '#e11d48',
  },
  {
    key: 'violet',
    label: 'Violet',
    darkHex: '#a78bfa',
    lightHex: '#6d28d9',
    swatchDark: '#a78bfa',
    swatchLight: '#7c3aed',
  },
  {
    key: 'slate',
    label: 'Slate',
    darkHex: '#94a3b8',
    lightHex: '#475569',
    swatchDark: '#94a3b8',
    swatchLight: '#64748b',
  },
  {
    key: 'gold',
    label: 'Gold',
    darkHex: '#fde047',
    lightHex: '#a16207',
    swatchDark: '#fde047',
    swatchLight: '#ca8a04',
  },
];

export const BLOCK_TYPE_OPTIONS = [
  {
    id: 'heading-1',
    type: 'heading',
    level: 1,
    label: 'Heading 1',
    shortLabel: 'H1',
    description: 'Song title or major heading',
    placeholder: 'Song title / मुख्य शीर्षक...',
    keywords: ['h1', 'heading', 'title', 'शीर्षक'],
    defaultStyle: { size: 'XXL', bold: true, color: 'default', align: 'left' },
  },
  {
    id: 'heading-2',
    type: 'heading',
    level: 2,
    label: 'Heading 2',
    shortLabel: 'H2',
    description: 'Large sub-heading',
    placeholder: 'Sub-heading...',
    keywords: ['h2', 'heading', 'subtitle'],
    defaultStyle: { size: 'XL', bold: true, color: 'default', align: 'left' },
  },
  {
    id: 'heading-3',
    type: 'heading',
    level: 3,
    label: 'Heading 3',
    shortLabel: 'H3',
    description: 'Compact heading',
    placeholder: 'Small heading...',
    keywords: ['h3', 'heading', 'small'],
    defaultStyle: { size: 'L', bold: true, color: 'default', align: 'left' },
  },
  {
    id: 'section',
    type: 'section',
    level: null,
    label: 'Section Label',
    shortLabel: 'SEC',
    description: 'Section tag like मुखडा, अंतरा, कोरस',
    placeholder: 'मुखडा / अंतरा / कोरस...',
    keywords: ['section', 'verse', 'chorus', 'mukda', 'antara', 'मुखडा', 'अंतरा', 'कोरस'],
    defaultStyle: { size: 'M', bold: true, color: 'amber', align: 'left' },
  },
  {
    id: 'line',
    type: 'line',
    level: null,
    label: 'Lyric Line',
    shortLabel: 'LINE',
    description: 'Standard sung lyric line',
    placeholder: 'Type lyric line... (or "/" for commands)',
    keywords: ['line', 'lyric', 'text', 'ओळ'],
    defaultStyle: { size: 'L', bold: false, color: 'default', align: 'left' },
  },
  {
    id: 'marker',
    type: 'marker',
    level: null,
    label: 'Marker',
    shortLabel: 'MRK',
    description: 'Non-sung stage note (e.g. इन्स्ट्रुमेंटल)',
    placeholder: 'इन्स्ट्रुमेंटल / आलाप / Stage cue...',
    keywords: ['marker', 'cue', 'instrumental', 'note', 'इन्स्ट्रुमेंटल'],
    defaultStyle: { size: 'M', bold: false, color: 'slate', align: 'left' },
  },
  {
    id: 'spacer',
    type: 'spacer',
    level: null,
    label: 'Spacer',
    shortLabel: 'GAP',
    description: 'Visual divider / breathing gap',
    placeholder: '',
    keywords: ['spacer', 'gap', 'divider', 'blank'],
    defaultStyle: { size: 'M', bold: false, color: 'default', align: 'left' },
  },
];

export function generateBlockId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `blk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getBlockTypeOption(type, level = null) {
  if (type === 'heading') {
    const resolvedLevel = level === 1 || level === 2 || level === 3 ? level : 1;
    return BLOCK_TYPE_OPTIONS.find((o) => o.type === 'heading' && o.level === resolvedLevel);
  }
  return BLOCK_TYPE_OPTIONS.find((o) => o.type === type) || BLOCK_TYPE_OPTIONS[4];
}

export const CUE_PRESETS = [
  'हळू',
  'जलद',
  'पुन्हा',
  'समाप्त करा',
  'पुढचे गाणे',
  'थांबा',
];

export const CUE_LEAD_OPTIONS = [
  { value: 0, label: 'On block', short: '0' },
  { value: 1, label: '1 before', short: '-1' },
  { value: 2, label: '2 before', short: '-2' },
  { value: 3, label: '3 before', short: '-3' },
];

export const CUE_TTL_OPTIONS = [4, 6, 10, 15];

export function getDefaultCueText(block) {
  if (!block || typeof block.text !== 'string') return '';
  const firstLine =
    block.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0) || '';
  return normalizeNfc(firstLine).slice(0, 48);
}

export function normalizeCue(rawCue) {
  if (!rawCue || typeof rawCue !== 'object') return null;
  const rawLead = Number(rawCue.leadBlocks);
  const rawTtl = Number(rawCue.ttlSeconds);
  return {
    enabled: Boolean(rawCue.enabled),
    text: normalizeNfc(typeof rawCue.text === 'string' ? rawCue.text : '').slice(0, 48),
    leadBlocks: Number.isFinite(rawLead) ? Math.max(0, Math.min(5, Math.round(rawLead))) : 1,
    ttlSeconds: Number.isFinite(rawTtl) ? Math.max(1, Math.min(30, Math.round(rawTtl))) : 6,
  };
}

export function createBlock(type = 'line', overrides = {}) {
  const option = getBlockTypeOption(type, overrides.level ?? (type === 'heading' ? 1 : null));
  const styleOverrides = overrides.style || {};
  const style = {
    size: BLOCK_SIZE_PRESETS.includes(styleOverrides.size)
      ? styleOverrides.size
      : option.defaultStyle.size,
    bold: typeof styleOverrides.bold === 'boolean' ? styleOverrides.bold : option.defaultStyle.bold,
    color: BLOCK_COLOR_PRESETS.some((c) => c.key === styleOverrides.color)
      ? styleOverrides.color
      : option.defaultStyle.color,
    align: styleOverrides.align === 'center' ? 'center' : option.defaultStyle.align,
  };

  const text = typeof overrides.text === 'string' ? normalizeNfc(overrides.text) : '';
  const html =
    type === 'spacer'
      ? null
      : typeof overrides.html === 'string'
        ? normalizeNfc(overrides.html)
        : null;

  return {
    id: overrides.id || generateBlockId(),
    type: option.type,
    level: option.type === 'heading' ? option.level : null,
    text: type === 'spacer' ? '' : text,
    html,
    style,
    cue: type === 'spacer' ? null : normalizeCue(overrides.cue),
  };
}

export function normalizeBlock(raw) {
  if (!raw || typeof raw !== 'object') {
    return createBlock('line');
  }
  const type = ['heading', 'section', 'line', 'marker', 'spacer'].includes(raw.type)
    ? raw.type
    : 'line';
  const level = type === 'heading' ? ([1, 2, 3].includes(raw.level) ? raw.level : 1) : null;
  const option = getBlockTypeOption(type, level);
  const rawStyle = raw.style && typeof raw.style === 'object' ? raw.style : {};

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateBlockId(),
    type,
    level,
    text: type === 'spacer' ? '' : normalizeNfc(typeof raw.text === 'string' ? raw.text : ''),
    html:
      type === 'spacer'
        ? null
        : typeof raw.html === 'string' && raw.html.length > 0
          ? normalizeNfc(raw.html)
          : null,
    style: {
      size: BLOCK_SIZE_PRESETS.includes(rawStyle.size) ? rawStyle.size : option.defaultStyle.size,
      bold: typeof rawStyle.bold === 'boolean' ? rawStyle.bold : option.defaultStyle.bold,
      color: BLOCK_COLOR_PRESETS.some((c) => c.key === rawStyle.color)
        ? rawStyle.color
        : option.defaultStyle.color,
      align: rawStyle.align === 'center' ? 'center' : 'left',
    },
    cue: type === 'spacer' ? null : normalizeCue(raw.cue),
  };
}

export function normalizeBlocks(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return [createBlock('line')];
  }
  return list.map(normalizeBlock);
}

export function getColorPreset(colorKey) {
  return BLOCK_COLOR_PRESETS.find((c) => c.key === colorKey) || BLOCK_COLOR_PRESETS[0];
}

export function getBlockColorHex(colorKey, theme = 'dark') {
  const preset = getColorPreset(colorKey);
  return theme === 'light' ? preset.lightHex : preset.darkHex;
}

function expandShortHex(hex) {
  const clean = hex.trim();
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(clean)) {
    return clean;
  }
  if (/^#[0-9a-f]{8}$/i.test(clean)) {
    return clean.slice(0, 7);
  }
  return null;
}

export function hexToRgba(hex, alpha = 0.14) {
  const expanded = typeof hex === 'string' ? expandShortHex(hex) : null;
  if (!expanded) {
    return `rgba(248, 250, 252, ${alpha})`;
  }
  const r = parseInt(expanded.slice(1, 3), 16);
  const g = parseInt(expanded.slice(3, 5), 16);
  const b = parseInt(expanded.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveBlockHighlightHex(block, theme = 'dark') {
  const styleColor = block?.style?.color;
  if (
    styleColor &&
    styleColor !== 'default' &&
    BLOCK_COLOR_PRESETS.some((c) => c.key === styleColor)
  ) {
    return getBlockColorHex(styleColor, theme);
  }

  const html = typeof block?.html === 'string' ? block.html : '';
  if (html) {
    const varMatch = html.match(/color\s*:\s*var\(--sangat-color-([a-z]+)\)/i);
    if (varMatch) {
      const key = varMatch[1].toLowerCase();
      if (key !== 'default' && BLOCK_COLOR_PRESETS.some((c) => c.key === key)) {
        return getBlockColorHex(key, theme);
      }
    }

    const hexMatch = html.match(/color\s*:\s*(#[0-9a-f]{3,8})\b/i);
    if (hexMatch) {
      const expanded = expandShortHex(hexMatch[1]);
      if (expanded) return expanded;
    }

    const rgbMatch = html.match(/color\s*:\s*rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
    if (rgbMatch) {
      const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
      return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
    }
  }

  return getBlockColorHex('default', theme);
}

export const EDITOR_SIZE_PX = {
  S: 15,
  M: 18,
  L: 22,
  XL: 28,
  XXL: 34,
};

export const SHOW_PREVIEW_SIZE_SCALE = {
  S: 0.72,
  M: 0.86,
  L: 1,
  XL: 1.24,
  XXL: 1.5,
};

export function getPreviewFontSizePx(sizeKey = 'L', baseLyricFontSize = 30) {
  const scale = SHOW_PREVIEW_SIZE_SCALE[sizeKey] ?? 1;
  return Math.round(Math.max(20, baseLyricFontSize) * scale);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getThemeCssVars(theme = 'dark') {
  const vars = {};
  for (const preset of BLOCK_COLOR_PRESETS) {
    vars[`--sangat-color-${preset.key}`] = theme === 'light' ? preset.lightHex : preset.darkHex;
  }
  return vars;
}

export function splitStanzas(rawText) {
  const normalized = normalizeNfc(String(rawText || ''))
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^(?:[ \t]*\n)+/, '')
    .replace(/(?:\n[ \t]*)+$/, '');

  if (!normalized) return [];

  return normalized
    .split(/\n[ \t]*\n+/)
    .map((chunk) => chunk.replace(/^(?:[ \t]*\n)+/, '').replace(/(?:\n[ \t]*)+$/, ''))
    .filter((chunk) => chunk.length > 0);
}

export function splitStanzasToBlocks(rawText) {
  return splitStanzas(rawText).map((stanza) => createBlock('line', { text: stanza }));
}

export function splitLinesToBlocks(rawText) {
  const normalized = normalizeNfc(String(rawText || ''))
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  // Trim leading and trailing blank lines
  while (rawLines.length > 0 && rawLines[0].trim() === '') rawLines.shift();
  while (rawLines.length > 0 && rawLines[rawLines.length - 1].trim() === '') rawLines.pop();

  if (rawLines.length === 0) return [];

  return rawLines.map((line) => createBlock('line', { text: line }));
}
