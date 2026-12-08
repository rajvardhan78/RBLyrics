import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  BLOCK_COLOR_PRESETS,
  BLOCK_SIZE_PRESETS,
  BLOCK_TYPE_OPTIONS,
  createBlock,
  getBlockColorHex,
  getDefaultCueText,
  hexToRgba,
  normalizeBlocks,
  resolveBlockHighlightHex,
  splitLinesToBlocks,
  splitStanzas,
  splitStanzasToBlocks,
} from '../blockSchema';
import SlashMenu, { filterSlashOptions } from '../SlashMenu';
import ScrollDashesRail from '../ScrollDashesRail';
import ShowPreviewPane from '../ShowPreviewPane';
import { EditorPage } from '../../../pages/EditorPage';
import { useShowStore } from '../../../stores/showStore';
import { useLiveStore } from '../../../stores/liveStore';
import { useSettingsStore } from '../../../stores/settingsStore';

describe('Editor blockSchema & Devanagari NFC', () => {
  it('supports all 7 block types and 5 size presets', () => {
    expect(BLOCK_TYPE_OPTIONS.map((o) => o.id)).toEqual([
      'heading-1',
      'heading-2',
      'heading-3',
      'section',
      'line',
      'marker',
      'spacer',
    ]);
    expect(BLOCK_SIZE_PRESETS).toEqual(['S', 'M', 'L', 'XL', 'XXL']);
    expect(BLOCK_COLOR_PRESETS).toHaveLength(8);
  });

  it('provides dark and light hex variants for all 8 color presets', () => {
    for (const preset of BLOCK_COLOR_PRESETS) {
      const darkHex = getBlockColorHex(preset.key, 'dark');
      const lightHex = getBlockColorHex(preset.key, 'light');
      expect(darkHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(lightHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(darkHex).not.toBe(lightHex);
    }
  });

  it('normalizes Devanagari test strings to NFC while preserving ZWJ and ZWNJ', () => {
    const zwj = '\u200D';
    const zwnj = '\u200C';
    const nfd = `क\u093C क्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ ${zwj}${zwnj}`;
    const blocks = normalizeBlocks([{ id: 'b1', type: 'line', text: nfd }]);
    expect(blocks[0].text).toBe(nfd.normalize('NFC'));
    expect(blocks[0].text).toContain(zwj);
    expect(blocks[0].text).toContain(zwnj);
  });

  it('keeps single-stanza multi-line paste in one block and splits only on blank lines', () => {
    const singleStanza = 'ओम नमो जी आद्या\r\nवेद प्रतिपाद्या\nजय जय स्वसंवेद्या\nआत्मरूपा\n';
    expect(splitStanzas(singleStanza)).toEqual([
      'ओम नमो जी आद्या\nवेद प्रतिपाद्या\nजय जय स्वसंवेद्या\nआत्मरूपा',
    ]);
    const singleBlocks = splitStanzasToBlocks(singleStanza);
    expect(singleBlocks).toHaveLength(1);
    expect(singleBlocks[0].type).toBe('line');
    expect(singleBlocks[0].text).toBe('ओम नमो जी आद्या\nवेद प्रतिपाद्या\nजय जय स्वसंवेद्या\nआत्मरूपा');

    const multiStanza = 'ओळ १\nओळ २\n\nओळ ३\nओळ ४\n   \nओळ ५';
    const multiBlocks = splitStanzasToBlocks(multiStanza);
    expect(multiBlocks).toHaveLength(3);
    expect(multiBlocks.map((b) => b.text)).toEqual(['ओळ १\nओळ २', 'ओळ ३\nओळ ४', 'ओळ ५']);

    // File line-splitter helper still splits per line
    expect(splitLinesToBlocks('A\nB\nC')).toHaveLength(3);
  });
});

describe('SlashMenu & ScrollDashesRail', () => {
  afterEach(() => cleanup());

  it('filters slash commands and triggers selection', () => {
    const filtered = filterSlashOptions('sec');
    expect(filtered.map((o) => o.type)).toEqual(['section']);

    const onSelect = vi.fn();
    render(<SlashMenu query="" activeIndex={3} onSelect={onSelect} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId('slash-option-section'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ type: 'section' }));
  });

  it('renders scroll dashes rail with long dashes for sections and jumps on click', () => {
    const blocks = [
      createBlock('section', { id: 's1', text: 'मुखडा' }),
      createBlock('line', { id: 'l1', text: 'जय जय विठोबा रखुमाई' }),
      createBlock('spacer', { id: 'sp1' }),
    ];
    const onSelectBlock = vi.fn();
    render(
      <ScrollDashesRail
        blocks={blocks}
        activeBlockId="s1"
        theme="dark"
        onSelectBlock={onSelectBlock}
      />
    );
    const rail = screen.getByTestId('scroll-dashes-rail');
    fireEvent.mouseEnter(rail);
    expect(screen.getByText('मुखडा')).toBeTruthy();

    fireEvent.click(screen.getByTestId('scroll-dash-l1'));
    expect(onSelectBlock).toHaveBeenCalledWith('l1');
  });
});

describe('EditorPage integration', () => {
  const sampleShow = {
    id: 'show-1',
    groupId: 'grp-1',
    title: 'Abhang Sandhya',
    status: 'draft',
    contentVersion: 0,
    songs: [
      {
        id: 'song-1',
        showId: 'show-1',
        order: 0,
        title: 'पांडुरंग अष्टक',
        version: 1,
        content: [
          createBlock('section', { id: 'blk-1', text: 'मुखडा' }),
          createBlock('line', { id: 'blk-2', text: 'महायोगपीठे तटे भीमरथ्या' }),
        ],
      },
    ],
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
    useSettingsStore.setState({ theme: 'dark', fontFamily: 'noto', lyricFontSize: 30 });
    useLiveStore.setState({ showId: null, status: 'idle' });
    useShowStore.setState({
      activeShow: structuredClone(sampleShow),
      loading: false,
      error: null,
      fetchShow: vi.fn().mockResolvedValue(structuredClone(sampleShow)),
      updateSong: vi.fn().mockImplementation(async (songId, payload) => ({
        id: songId,
        version: 2,
        ...payload,
      })),
      publishShow: vi.fn().mockResolvedValue({ contentVersion: 1 }),
      fetchSongVersions: vi.fn().mockResolvedValue([]),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  function renderEditor() {
    return render(
      <MemoryRouter initialEntries={['/shows/show-1/editor']}>
        <Routes>
          <Route path="/shows/:showId/editor" element={<EditorPage />} />
        </Routes>
      </MemoryRouter>
    );
  }

  it('toggles between Edit and Show Mode Preview with Scroll Dashes rail', () => {
    renderEditor();
    expect(screen.getByTestId('editor-page')).toBeTruthy();
    expect(screen.getByTestId('editor-block-blk-1')).toBeTruthy();

    fireEvent.click(screen.getByTestId('mode-preview-button'));
    expect(screen.getByTestId('show-preview-pane')).toBeTruthy();
    expect(screen.getByTestId('scroll-dashes-rail')).toBeTruthy();
  });

  it('updates block style from Inspector, supports Ctrl+Z / Ctrl+Shift+Z, and autosaves after 2s', async () => {
    const updateSongMock = useShowStore.getState().updateSong;
    renderEditor();

    // Select second block and change size to XXL in Inspector
    fireEvent.click(screen.getByTestId('editor-block-blk-2'));
    fireEvent.click(screen.getByTestId('inspector-size-XXL'));
    expect(screen.getByTestId('save-status-indicator').textContent).toContain('Unsaved');

    // Undo via Ctrl+Z, then Redo via Ctrl+Shift+Z
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('undo-button')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });

    // Advance 2 seconds to trigger autosave
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });

    expect(updateSongMock).toHaveBeenCalledTimes(1);
    const [, payload] = updateSongMock.mock.calls[0];
    expect(payload.content[1].style.size).toBe('XXL');
  });

  it('enforces Live Edit Lock when show status is live', () => {
    useShowStore.setState({
      activeShow: { ...structuredClone(sampleShow), status: 'live' },
      fetchShow: vi.fn().mockResolvedValue({ ...structuredClone(sampleShow), status: 'live' }),
    });
    renderEditor();

    expect(screen.getByTestId('live-edit-lock-banner')).toBeTruthy();
    expect(screen.getByTestId('inspector-publish-button').disabled).toBe(true);
    expect(screen.getByTestId('inspector-size-XL').disabled).toBe(true);
    expect(screen.queryByTestId('quick-add-line')).toBeNull();
  });

  it('inserts intrablock line break on Shift+Enter and creates new block on Enter', async () => {
    const updateSongMock = useShowStore.getState().updateSong;
    renderEditor();

    const block2 = screen.getByTestId('editor-block-blk-2');
    const pm = block2.querySelector('.ProseMirror');
    expect(pm).toBeTruthy();

    // Shift+Enter should insert <br> inside the SAME block (still 2 blocks total)
    await act(async () => {
      fireEvent.keyDown(pm, { key: 'Enter', shiftKey: true });
    });
    expect(screen.getAllByTestId(/^editor-block-/)).toHaveLength(2);
    expect(pm.querySelector('br')).toBeTruthy();

    // Plain Enter (without Shift) should create a 3rd block below
    await act(async () => {
      fireEvent.keyDown(pm, { key: 'Enter', shiftKey: false });
    });
    expect(screen.getAllByTestId(/^editor-block-/)).toHaveLength(3);

    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(updateSongMock).toHaveBeenCalledTimes(1);
    const [, payload] = updateSongMock.mock.calls[0];
    expect(payload.content).toHaveLength(3);
    expect(payload.content[1].text).toContain('\n');
  });

  it('pastes a multi-line stanza into one block and splits only on blank lines', async () => {
    const updateSongMock = useShowStore.getState().updateSong;
    renderEditor();

    const block2 = screen.getByTestId('editor-block-blk-2');
    const pm = block2.querySelector('.ProseMirror');

    // Paste 4-line stanza with NO blank lines -> stays in same 2 blocks
    await act(async () => {
      fireEvent.paste(pm, {
        clipboardData: {
          getData: () => 'ओळ एक\nओळ दोन\nओळ तीन\nओळ चार',
        },
      });
    });
    expect(screen.getAllByTestId(/^editor-block-/)).toHaveLength(2);

    // Paste 2 stanzas separated by a blank line -> creates 1 extra block (total 3 blocks)
    await act(async () => {
      fireEvent.paste(pm, {
        clipboardData: {
          getData: () => 'कडवे १ ओळ १\nकडवे १ ओळ २\n\nकडवे २ ओळ १\nकडवे २ ओळ २',
        },
      });
    });
    expect(screen.getAllByTestId(/^editor-block-/)).toHaveLength(3);

    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(updateSongMock).toHaveBeenCalledTimes(1);
    const [, payload] = updateSongMock.mock.calls[0];
    expect(payload.content).toHaveLength(3);
    expect(payload.content[1].text).toContain('कडवे १ ओळ १\nकडवे १ ओळ २');
    expect(payload.content[2].text).toContain('कडवे २ ओळ १\nकडवे २ ओळ २');
  });

  it('renders multi-line stanza blocks with preserved line breaks in ShowPreviewPane', () => {
    const blocks = [
      createBlock('line', { id: 'stanza-1', text: 'ओळ १\nओळ २\nओळ ३' }),
    ];
    render(
      <ShowPreviewPane
        songTitle="Abhang"
        blocks={blocks}
        activeBlockId="stanza-1"
        theme="dark"
      />
    );
    const textEl = screen.getByText(/ओळ १/);
    const blockEl = textEl.closest('[lang="mr"]');
    expect(blockEl.className).toContain('whitespace-pre-line');
    expect(textEl.textContent).toBe('ओळ १\nओळ २\nओळ ३');
  });

  it('normalizes block Auto Cue metadata and computes default cue text', () => {
    const blk = createBlock('line', {
      text: 'पहिली ओळ\nदुसरी ओळ',
      cue: {
        enabled: true,
        text: 'क\u093C'.repeat(30),
        leadBlocks: 9,
        ttlSeconds: 99,
      },
    });
    expect(getDefaultCueText(blk)).toBe('पहिली ओळ');
    expect(blk.cue.enabled).toBe(true);
    expect(blk.cue.text.length).toBeLessThanOrEqual(48);
    expect(blk.cue.text).toBe(blk.cue.text.normalize('NFC'));
    expect(blk.cue.leadBlocks).toBe(5);
    expect(blk.cue.ttlSeconds).toBe(30);
  });

  it('toggles Auto Cue in Inspector, edits cue text/leadBlocks, lists in Song Cue Sequence, and autosaves', async () => {
    const updateSongMock = useShowStore.getState().updateSong;
    renderEditor();

    fireEvent.click(screen.getByTestId('editor-block-blk-2'));
    fireEvent.click(screen.getByTestId('inspector-cue-toggle'));

    expect(screen.getByTestId('block-cue-badge-blk-2')).toBeTruthy();
    expect(screen.getByTestId('cue-sequence-item-blk-2')).toBeTruthy();

    fireEvent.change(screen.getByTestId('inspector-cue-text'), {
      target: { value: 'पुन्हा घ्या' },
    });
    fireEvent.click(screen.getByTestId('inspector-cue-lead-2'));
    fireEvent.click(screen.getByTestId('inspector-cue-ttl-10'));

    expect(screen.getByTestId('block-cue-badge-blk-2').textContent).toContain('Cue (-2)');
    expect(screen.getByTestId('block-cue-badge-blk-2').textContent).toContain('पुन्हा घ्या');

    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(updateSongMock).toHaveBeenCalledTimes(1);
    const [, payload] = updateSongMock.mock.calls[0];
    expect(payload.content[1].cue).toEqual({
      enabled: true,
      text: 'पुन्हा घ्या',
      leadBlocks: 2,
      ttlSeconds: 10,
    });
  });

  it('triggers ShowPreviewPane Auto Cue Strip when preceding block is selected and re-arms on step-away', () => {
    const blocks = [
      createBlock('section', { id: 'p-1', text: 'मुखडा' }),
      createBlock('line', { id: 'p-2', text: 'ओळ १' }),
      createBlock('line', {
        id: 'p-3',
        text: 'ओळ २',
        cue: { enabled: true, text: 'हळू', leadBlocks: 1, ttlSeconds: 6 },
      }),
    ];

    const { rerender } = render(
      <ShowPreviewPane songTitle="Abhang" blocks={blocks} activeBlockId="p-1" theme="dark" />
    );
    expect(screen.queryByTestId('preview-cue-strip')).toBeNull();

    // Moving to p-2 (1 block before p-3) triggers Auto Cue Strip
    rerender(
      <ShowPreviewPane songTitle="Abhang" blocks={blocks} activeBlockId="p-2" theme="dark" />
    );
    const strip = screen.getByTestId('preview-cue-strip');
    expect(strip.textContent).toContain('AUTO CUE');
    expect(strip.textContent).toContain('हळू');

    // Dismissing and stepping onto p-3 should NOT duplicate trigger in same pass
    fireEvent.click(screen.getByLabelText('Dismiss cue preview'));
    expect(screen.queryByTestId('preview-cue-strip')).toBeNull();

    rerender(
      <ShowPreviewPane songTitle="Abhang" blocks={blocks} activeBlockId="p-3" theme="dark" />
    );
    expect(screen.queryByTestId('preview-cue-strip')).toBeNull();

    // Stepping back out of window (p-1) and re-entering (p-2) re-arms Auto Cue
    rerender(
      <ShowPreviewPane songTitle="Abhang" blocks={blocks} activeBlockId="p-1" theme="dark" />
    );
    rerender(
      <ShowPreviewPane songTitle="Abhang" blocks={blocks} activeBlockId="p-2" theme="dark" />
    );
    expect(screen.getByTestId('preview-cue-strip').textContent).toContain('हळू');
  });

  it('styles active block highlight dynamically to match white (default), red (rose), and yellow (amber/gold) lyrics', () => {
    const whiteBlk = createBlock('line', { id: 'c-white', text: 'White line', style: { color: 'default' } });
    const redBlk = createBlock('line', { id: 'c-red', text: 'Red line', style: { color: 'rose' } });
    const amberBlk = createBlock('line', { id: 'c-amber', text: 'Amber line', style: { color: 'amber' } });
    const goldBlk = createBlock('line', { id: 'c-gold', text: 'Gold line', style: { color: 'gold' } });
    const inlineRoseBlk = createBlock('line', {
      id: 'c-inline-rose',
      text: 'Inline rose',
      html: '<p><span style="color: var(--sangat-color-rose)">Inline rose</span></p>',
      style: { color: 'default' },
    });

    expect(resolveBlockHighlightHex(whiteBlk, 'dark')).toBe('#f8fafc');
    expect(resolveBlockHighlightHex(redBlk, 'dark')).toBe('#fb7185');
    expect(resolveBlockHighlightHex(amberBlk, 'dark')).toBe('#fbbf24');
    expect(resolveBlockHighlightHex(goldBlk, 'dark')).toBe('#fde047');
    expect(resolveBlockHighlightHex(inlineRoseBlk, 'dark')).toBe('#fb7185');
    expect(hexToRgba('#fb7185', 0.14)).toBe('rgba(251, 113, 133, 0.14)');

    const allBlocks = [whiteBlk, redBlk, amberBlk, goldBlk];
    const { rerender } = render(
      <ShowPreviewPane songTitle="Colors" blocks={allBlocks} activeBlockId="c-white" theme="dark" />
    );

    const whiteEl = screen.getByTestId('preview-block-c-white');
    expect(whiteEl.style.backgroundColor).toBe('rgba(248, 250, 252, 0.14)');
    expect(whiteEl.style.borderLeftColor).toBe('rgb(248, 250, 252)');

    rerender(
      <ShowPreviewPane songTitle="Colors" blocks={allBlocks} activeBlockId="c-red" theme="dark" />
    );
    const redEl = screen.getByTestId('preview-block-c-red');
    expect(redEl.style.backgroundColor).toBe('rgba(251, 113, 133, 0.14)');
    expect(redEl.style.borderLeftColor).toBe('rgb(251, 113, 133)');

    rerender(
      <ShowPreviewPane songTitle="Colors" blocks={allBlocks} activeBlockId="c-gold" theme="dark" />
    );
    const goldEl = screen.getByTestId('preview-block-c-gold');
    expect(goldEl.style.backgroundColor).toBe('rgba(253, 224, 71, 0.14)');
    expect(goldEl.style.borderLeftColor).toBe('rgb(253, 224, 71)');
  });
});
