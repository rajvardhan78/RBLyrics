import { normalizeNfc } from '../../services/auth';

export const SHOW_SIZE_PRESETS = ['S', 'M', 'L', 'XL', 'XXL'];

export const SHOW_COLOR_PRESETS = [
  { key: 'default', label: 'Default', darkHex: '#f8fafc', lightHex: '#0f172a' },
  { key: 'amber', label: 'Amber', darkHex: '#fbbf24', lightHex: '#b45309' },
  { key: 'sky', label: 'Sky', darkHex: '#38bdf8', lightHex: '#0369a1' },
  { key: 'emerald', label: 'Emerald', darkHex: '#34d399', lightHex: '#047857' },
  { key: 'rose', label: 'Rose', darkHex: '#fb7185', lightHex: '#be123c' },
  { key: 'violet', label: 'Violet', darkHex: '#a78bfa', lightHex: '#6d28d9' },
  { key: 'slate', label: 'Slate', darkHex: '#94a3b8', lightHex: '#475569' },
  { key: 'gold', label: 'Gold', darkHex: '#fde047', lightHex: '#a16207' },
];

export const SHOW_SIZE_SCALE = {
  S: 0.72,
  M: 0.86,
  L: 1,
  XL: 1.24,
  XXL: 1.5,
};

export const DEFAULT_CUE_PRESETS = [
  { key: '1', text: 'हळू', label: 'Slow down' },
  { key: '2', text: 'जलद', label: 'Speed up' },
  { key: '3', text: 'पुन्हा', label: 'Repeat' },
  { key: '4', text: 'समाप्त करा', label: 'Wrap up' },
  { key: '5', text: 'पुढचे गाणे', label: 'Next song' },
  { key: '6', text: 'थांबा', label: 'Pause / Stop' },
];

export function getShowColorHex(colorKey = 'default', theme = 'dark') {
  const preset = SHOW_COLOR_PRESETS.find((c) => c.key === colorKey) || SHOW_COLOR_PRESETS[0];
  return theme === 'light' ? preset.lightHex : preset.darkHex;
}

export function resolveBlockHighlightHex(block, theme = 'dark') {
  const styleColor = block?.style?.color;
  if (styleColor && styleColor !== 'default') {
    const known = SHOW_COLOR_PRESETS.find((c) => c.key === styleColor);
    if (known) {
      return theme === 'light' ? known.lightHex : known.darkHex;
    }
  }

  // Fallback: inspect inline color in block.html if style.color is default or omitted
  if (typeof block?.html === 'string' && block.html.trim()) {
    const varMatch = block.html.match(/var\(--sangat-color-([a-z]+)\)/i);
    if (varMatch) {
      const key = varMatch[1].toLowerCase();
      const preset = SHOW_COLOR_PRESETS.find((c) => c.key === key);
      if (preset) {
        return theme === 'light' ? preset.lightHex : preset.darkHex;
      }
    }
    const hexMatch = block.html.match(/color:\s*(#[0-9a-fA-F]{3,8})\b/i);
    if (hexMatch) {
      return hexMatch[1];
    }
    const rgbMatch = block.html.match(/color:\s*(rgb\([^)]+\))/i);
    if (rgbMatch) {
      return rgbMatch[1];
    }
  }

  return getShowColorHex(styleColor || 'default', theme);
}

export function hexToRgba(color, alpha = 0.14) {
  if (!color || typeof color !== 'string') {
    return `rgba(248, 250, 252, ${alpha})`;
  }
  const trimmed = color.trim();
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  let hex = trimmed.replace(/^#/, '');
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  if (hex.length >= 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(248, 250, 252, ${alpha})`;
}

export function getShowFontSizePx(sizeKey = 'L', baseLyricFontSize = 30) {
  const scale = SHOW_SIZE_SCALE[sizeKey] ?? 1;
  const safeBase = Math.max(20, Number(baseLyricFontSize) || 30);
  return Math.round(safeBase * scale);
}

export function getShowThemeCssVars(theme = 'dark') {
  const vars = {};
  for (const preset of SHOW_COLOR_PRESETS) {
    vars[`--sangat-color-${preset.key}`] = theme === 'light' ? preset.lightHex : preset.darkHex;
  }
  return vars;
}

const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'SPAN', 'MARK']);
const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\([^)]+\)|var\(--sangat-color-[a-z]+\))$/;

export function sanitizeInlineHtml(rawHtml) {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) return null;
  const normalized = normalizeNfc(rawHtml);

  if (typeof document === 'undefined') {
    return normalized.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }

  const template = document.createElement('template');
  template.innerHTML = normalized;

  const cleanNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return;
    if (node.nodeType !== Node.ELEMENT_NODE) {
      node.remove();
      return;
    }

    const tag = node.tagName.toUpperCase();
    if (!ALLOWED_TAGS.has(tag)) {
      if (tag === 'SCRIPT' || tag === 'STYLE') {
        node.remove();
        return;
      }
      const parent = node.parentNode;
      if (parent) {
        while (node.firstChild) {
          cleanNode(node.firstChild);
          parent.insertBefore(node.firstChild, node);
        }
        node.remove();
      }
      return;
    }

    // Strip all attributes except safe inline color styling
    const safeColor = node.style?.color && SAFE_COLOR_RE.test(node.style.color.trim())
      ? node.style.color.trim()
      : null;
    const safeBg = node.style?.backgroundColor && SAFE_COLOR_RE.test(node.style.backgroundColor.trim())
      ? node.style.backgroundColor.trim()
      : null;

    for (const attr of Array.from(node.attributes)) {
      node.removeAttribute(attr.name);
    }
    if (safeColor) node.style.color = safeColor;
    if (safeBg) node.style.backgroundColor = safeBg;

    for (const child of Array.from(node.childNodes)) {
      cleanNode(child);
    }
  };

  for (const child of Array.from(template.content.childNodes)) {
    cleanNode(child);
  }

  return template.innerHTML;
}

export function getSongBlocks(song) {
  if (!song) return [];
  const raw = Array.isArray(song.blocks) ? song.blocks : Array.isArray(song.content) ? song.content : [];
  return raw.filter(Boolean);
}

export function isNavigableBlock(block) {
  return Boolean(block && block.type !== 'spacer');
}

export function getFirstNavigableBlockId(song) {
  const blocks = getSongBlocks(song);
  const found = blocks.find(isNavigableBlock) || blocks[0];
  return found ? found.id : null;
}

export function findNextLinePosition(songs, currentSongId, currentBlockId, direction = 1) {
  if (!Array.isArray(songs) || songs.length === 0) return null;
  let songIdx = songs.findIndex((s) => s.id === currentSongId);
  if (songIdx < 0) songIdx = 0;

  const song = songs[songIdx];
  const blocks = getSongBlocks(song);
  const navigable = blocks.filter(isNavigableBlock);

  if (navigable.length > 0) {
    const curNavIdx = navigable.findIndex((b) => b.id === currentBlockId);
    if (curNavIdx >= 0) {
      const nextNavIdx = curNavIdx + direction;
      if (nextNavIdx >= 0 && nextNavIdx < navigable.length) {
        return { songId: song.id, blockId: navigable[nextNavIdx].id };
      }
    } else if (blocks.length > 0) {
      // If current block was a spacer, locate nearest navigable block in direction
      const rawIdx = blocks.findIndex((b) => b.id === currentBlockId);
      if (rawIdx >= 0) {
        if (direction > 0) {
          const after = blocks.slice(rawIdx + 1).find(isNavigableBlock);
          if (after) return { songId: song.id, blockId: after.id };
        } else {
          const before = [...blocks.slice(0, rawIdx)].reverse().find(isNavigableBlock);
          if (before) return { songId: song.id, blockId: before.id };
        }
      }
      return { songId: song.id, blockId: navigable[0].id };
    }
  }

  // Move to adjacent song
  let targetSongIdx = songIdx + direction;
  while (targetSongIdx >= 0 && targetSongIdx < songs.length) {
    const targetSong = songs[targetSongIdx];
    const targetNav = getSongBlocks(targetSong).filter(isNavigableBlock);
    if (targetNav.length > 0) {
      const targetBlock = direction > 0 ? targetNav[0] : targetNav[targetNav.length - 1];
      return { songId: targetSong.id, blockId: targetBlock.id };
    }
    targetSongIdx += direction;
  }

  return null;
}

export function findNextSectionPosition(songs, currentSongId, currentBlockId, direction = 1) {
  if (!Array.isArray(songs) || songs.length === 0) return null;
  let songIdx = songs.findIndex((s) => s.id === currentSongId);
  if (songIdx < 0) songIdx = 0;

  const song = songs[songIdx];
  const blocks = getSongBlocks(song);
  const curIdx = Math.max(0, blocks.findIndex((b) => b.id === currentBlockId));
  const isSectionLike = (b) => b && (b.type === 'section' || b.type === 'heading');

  if (direction > 0) {
    const nextSec = blocks.slice(curIdx + 1).find(isSectionLike);
    if (nextSec) return { songId: song.id, blockId: nextSec.id };
    return findNextSongPosition(songs, currentSongId, 1);
  }

  // Going backward: find section strictly before current block
  const prevSec = [...blocks.slice(0, curIdx)].reverse().find(isSectionLike);
  if (prevSec) return { songId: song.id, blockId: prevSec.id };

  // Otherwise move to last section (or first block) of previous song
  if (songIdx > 0) {
    const prevSong = songs[songIdx - 1];
    const prevBlocks = getSongBlocks(prevSong);
    const lastSec = [...prevBlocks].reverse().find(isSectionLike) || prevBlocks.find(isNavigableBlock);
    if (lastSec) return { songId: prevSong.id, blockId: lastSec.id };
  }

  const firstNav = blocks.find(isNavigableBlock);
  return firstNav ? { songId: song.id, blockId: firstNav.id } : null;
}

export function findNextSongPosition(songs, currentSongId, direction = 1) {
  if (!Array.isArray(songs) || songs.length === 0) return null;
  const songIdx = songs.findIndex((s) => s.id === currentSongId);
  const nextIdx = songIdx < 0 ? 0 : songIdx + direction;
  if (nextIdx < 0 || nextIdx >= songs.length) return null;

  for (let i = nextIdx; i >= 0 && i < songs.length; i += direction) {
    const firstId = getFirstNavigableBlockId(songs[i]);
    if (firstId) return { songId: songs[i].id, blockId: firstId };
  }
  return null;
}
