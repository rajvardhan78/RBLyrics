import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  findNextLinePosition,
  findNextSectionPosition,
  findNextSongPosition,
  hexToRgba,
  resolveBlockHighlightHex,
  sanitizeInlineHtml,
} from '../showStyles';
import { CueStrip } from '../CueStrip';
import { ScrollDashesRail } from '../ScrollDashesRail';
import { LyricsReader } from '../LyricsReader';
import { SettingsDrawer } from '../SettingsDrawer';
import { WaitingForShow } from '../WaitingForShow';
import { ShowHeader } from '../ShowHeader';
import { ShowModePage } from '../../../pages/ShowModePage';
import { useLiveStore } from '../../../stores/liveStore';
import { useShowStore } from '../../../stores/showStore';
import { useAuthStore } from '../../../stores/authStore';

afterEach(() => {
  cleanup();
});

const SAMPLE_SONGS = [
  {
    id: 'song-1',
    order: 0,
    title: 'गणपती वंदना',
    blocks: [
      { id: 'b1', type: 'heading', level: 1, text: 'गणपती वंदना', style: { size: 'XXL', bold: true, color: 'gold', align: 'center' } },
      { id: 'b2', type: 'section', text: 'मुखडा', style: { size: 'M', bold: true, color: 'amber', align: 'left' } },
      { id: 'b3', type: 'line', text: 'क्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ', style: { size: 'L', bold: false, color: 'default', align: 'left' } },
      { id: 'b4', type: 'spacer', text: '', style: { size: 'M', bold: false, color: 'default', align: 'left' } },
      { id: 'b5', type: 'section', text: 'अंतरा', style: { size: 'M', bold: true, color: 'amber', align: 'left' } },
      { id: 'b6', type: 'line', text: 'सुखकर्ता दुखहर्ता वार्ता विघ्नाची', style: { size: 'L', bold: false, color: 'rose', align: 'left' } },
    ],
  },
  {
    id: 'song-2',
    order: 1,
    title: 'आरती',
    blocks: [
      { id: 'b7', type: 'section', text: 'मुखडा', style: { size: 'M', bold: true, color: 'amber', align: 'left' } },
      { id: 'b8', type: 'line', text: 'जय देव जय देव', style: { size: 'L', bold: false, color: 'default', align: 'left' } },
    ],
  },
];

describe('Show Mode utilities & components', () => {
  it('steps lines, sections, and songs while skipping spacer blocks', () => {
    expect(findNextLinePosition(SAMPLE_SONGS, 'song-1', 'b3', 1)).toEqual({
      songId: 'song-1',
      blockId: 'b5',
    });

    expect(findNextLinePosition(SAMPLE_SONGS, 'song-1', 'b6', 1)).toEqual({
      songId: 'song-2',
      blockId: 'b7',
    });

    expect(findNextSectionPosition(SAMPLE_SONGS, 'song-1', 'b3', 1)).toEqual({
      songId: 'song-1',
      blockId: 'b5',
    });

    expect(findNextSongPosition(SAMPLE_SONGS, 'song-1', 1)).toEqual({
      songId: 'song-2',
      blockId: 'b7',
    });
  });

  it('sanitizes inline HTML while preserving Devanagari, ZWJ/ZWNJ, and safe formatting', () => {
    const zwj = '\u200D';
    const zwnj = '\u200C';
    const raw = `<p><strong>मुखडा</strong> ${zwj}${zwnj}<script>alert(1)</script><span style="color: #fbbf24" onclick="evil()">ओळ</span><br>दुसरी ओळ</p>`;
    const clean = sanitizeInlineHtml(raw);
    expect(clean).toContain('<strong>मुखडा</strong>');
    expect(clean).toContain('<br>');
    expect(clean).toContain(zwj);
    expect(clean).toContain(zwnj);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
  });

  it('resolves dynamic highlight colors matching white (default), red (rose), and yellow (amber/gold) lyrics', () => {
    expect(
      resolveBlockHighlightHex({ style: { color: 'default' } }, 'dark')
    ).toBe('#f8fafc');
    expect(
      resolveBlockHighlightHex({ style: { color: 'rose' } }, 'dark')
    ).toBe('#fb7185');
    expect(
      resolveBlockHighlightHex({ style: { color: 'amber' } }, 'dark')
    ).toBe('#fbbf24');
    expect(
      resolveBlockHighlightHex(
        { style: { color: 'default' }, html: '<p><span style="color: var(--sangat-color-rose)">ओळ</span></p>' },
        'dark'
      )
    ).toBe('#fb7185');
    expect(hexToRgba('#fb7185', 0.14)).toBe('rgba(251, 113, 133, 0.14)');
  });

  it('applies dynamic highlight box color matching white, red, and yellow lyrics in LyricsReader', () => {
    const colorSongs = [
      {
        id: 'color-song',
        order: 0,
        title: 'Color Test',
        blocks: [
          { id: 'c-white', type: 'line', text: 'पांढरी ओळ', style: { size: 'L', bold: false, color: 'default', align: 'left' } },
          { id: 'c-red', type: 'line', text: 'लाल ओळ', style: { size: 'L', bold: false, color: 'rose', align: 'left' } },
          { id: 'c-yellow', type: 'line', text: 'पिवळी ओळ', style: { size: 'L', bold: false, color: 'amber', align: 'left' } },
        ],
      },
    ];

    const { rerender } = render(
      <LyricsReader
        songs={colorSongs}
        liveSongId="color-song"
        liveBlockId="c-white"
        connectionState="connected"
        theme="dark"
      />
    );

    const whiteCard = screen.getByText('पांढरी ओळ').closest('[role="button"]');
    expect(whiteCard.getAttribute('data-active-highlight')).toBe('#f8fafc');
    expect(whiteCard.style.backgroundColor).toBe('rgba(248, 250, 252, 0.14)');

    rerender(
      <LyricsReader
        songs={colorSongs}
        liveSongId="color-song"
        liveBlockId="c-red"
        connectionState="connected"
        theme="dark"
      />
    );
    const redCard = screen.getByText('लाल ओळ').closest('[role="button"]');
    expect(redCard.getAttribute('data-active-highlight')).toBe('#fb7185');
    expect(redCard.style.backgroundColor).toBe('rgba(251, 113, 133, 0.14)');

    rerender(
      <LyricsReader
        songs={colorSongs}
        liveSongId="color-song"
        liveBlockId="c-yellow"
        connectionState="connected"
        theme="dark"
      />
    );
    const yellowCard = screen.getByText('पिवळी ओळ').closest('[role="button"]');
    expect(yellowCard.getAttribute('data-active-highlight')).toBe('#fbbf24');
    expect(yellowCard.style.backgroundColor).toBe('rgba(251, 191, 36, 0.14)');
  });

  it('renders multi-line stanza blocks with preserved line breaks in LyricsReader', () => {
    const stanzaSongs = [
      {
        id: 'stanza-song',
        order: 0,
        title: 'Stanza Song',
        blocks: [
          {
            id: 'stanza-plain',
            type: 'line',
            text: 'पहिली ओळ\nदुसरी ओळ\nतिसरी ओळ\nचौथी ओळ',
            html: null,
            style: { size: 'L', bold: false, color: 'default', align: 'left' },
          },
          {
            id: 'stanza-html',
            type: 'line',
            text: 'अंतरा १\nअंतरा २',
            html: '<p><strong>अंतरा १</strong><br>अंतरा २</p>',
            style: { size: 'L', bold: false, color: 'amber', align: 'left' },
          },
        ],
      },
    ];

    const { container } = render(
      <LyricsReader
        songs={stanzaSongs}
        liveSongId="stanza-song"
        liveBlockId="stanza-plain"
        connectionState="connected"
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
      />
    );

    const plainSpan = screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'पहिली ओळ\nदुसरी ओळ\nतिसरी ओळ\nचौथी ओळ');
    expect(plainSpan).toBeTruthy();
    expect(plainSpan.className).toContain('whitespace-pre-line');

    const htmlLine = container.querySelector('strong');
    expect(htmlLine?.textContent).toBe('अंतरा १');
    expect(htmlLine?.parentElement?.querySelector('br')).toBeTruthy();
    expect(htmlLine?.parentElement?.textContent).toContain('अंतरा २');
  });

  it('renders CueStrip with 3x flash animation, AUTO CUE badge, and respects expiry', () => {
    const future = new Date(Date.now() + 6000).toISOString();
    const { rerender } = render(
      <CueStrip
        activeCue={{
          id: 'cue-1',
          text: 'हळू',
          senderName: 'Raj',
          targetDeviceIds: [],
          sentAt: new Date().toISOString(),
          expiresAt: future,
        }}
        theme="dark"
      />
    );

    expect(screen.getByText('हळू')).toBeTruthy();
    expect(document.querySelector('.animate-cue-flash')).toBeTruthy();

    const past = new Date(Date.now() - 1000).toISOString();
    rerender(
      <CueStrip
        activeCue={{
          id: 'cue-1',
          text: 'हळू',
          senderName: 'Raj',
          targetDeviceIds: [],
          expiresAt: past,
        }}
        theme="dark"
      />
    );
    expect(screen.queryByText('हळू')).toBeNull();
    expect(screen.getByText('No active cue')).toBeTruthy();

    rerender(
      <CueStrip
        activeCue={{
          id: 'cue-auto-1',
          text: 'अंतरा तयार',
          senderName: 'Auto Cue',
          targetDeviceIds: [],
          sentAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 6000).toISOString(),
        }}
        theme="dark"
      />
    );
    expect(screen.getByText('AUTO CUE')).toBeTruthy();
    expect(screen.getByText('अंतरा तयार')).toBeTruthy();
    expect(screen.getByText('Auto Cue Sequence')).toBeTruthy();
    expect(document.querySelector('.animate-cue-flash')).toBeTruthy();
  });

  it('shows subtle queued cue indicator on LyricsReader blocks and ScrollDashesRail dashes when block.cue.enabled is true', () => {
    const queuedSongs = [
      {
        id: 'queued-song',
        order: 0,
        title: 'Queued Song',
        blocks: [
          {
            id: 'q1',
            type: 'line',
            text: 'पहिली ओळ',
            style: { size: 'L', bold: false, color: 'default', align: 'left' },
          },
          {
            id: 'q2',
            type: 'section',
            text: 'अंतरा\nदुसरी ओळ',
            cue: { enabled: true, text: 'हळू घ्या', leadBlocks: 1, ttlSeconds: 6 },
            style: { size: 'M', bold: true, color: 'amber', align: 'left' },
          },
        ],
      },
    ];

    render(
      <LyricsReader
        songs={queuedSongs}
        liveSongId="queued-song"
        liveBlockId="q1"
        connectionState="connected"
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
      />
    );

    const badge = screen.getByTestId('block-auto-cue-badge');
    expect(badge.textContent).toContain('Auto Cue (-1): हळू घ्या');
    expect(screen.getByTestId('rail-cue-dot')).toBeTruthy();
    const multiText = screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'अंतरा\nदुसरी ओळ');
    expect(multiText.className).toContain('whitespace-pre-line');
    expect(multiText.closest('[lang="mr"]')).toBeTruthy();
  });

  it('expands ScrollDashesRail on hover to show section labels and triggers navigation on click', () => {
    const onSelectBlock = vi.fn();
    render(
      <ScrollDashesRail
        song={SAMPLE_SONGS[0]}
        activeBlockId="b3"
        selectedBlockId={null}
        theme="dark"
        onSelectBlock={onSelectBlock}
      />
    );

    const rail = screen.getByLabelText('Song section and line rail');
    fireEvent.mouseEnter(rail);

    const sectionBtn = screen.getByRole('button', { name: 'अंतरा' });
    expect(sectionBtn).toBeTruthy();
    fireEvent.click(sectionBtn);
    expect(onSelectBlock).toHaveBeenCalledWith(expect.objectContaining({ id: 'b5' }));
  });

  it('broadcasts smooth scroll sync (songId, blockId, blockProgress, scrollProgress) on block tap and scroll', () => {
    const onSyncScroll = vi.fn().mockResolvedValue(undefined);

    render(
      <LyricsReader
        songs={SAMPLE_SONGS}
        liveSongId="song-1"
        liveBlockId="b3"
        connectionState="connected"
        myDeviceId="device-local"
        senderDeviceId="device-remote"
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
        onSyncScroll={onSyncScroll}
      />
    );

    const targetLine = screen.getByText('सुखकर्ता दुखहर्ता वार्ता विघ्नाची');
    fireEvent.click(targetLine);

    expect(onSyncScroll).toHaveBeenCalledWith('song-1', 'b6', 0, expect.any(Number));

    const scrollContainer = targetLine.closest('.overflow-y-auto');
    fireEvent.scroll(scrollContainer);
    expect(onSyncScroll.mock.calls.length).toBeGreaterThanOrEqual(1);
  });

  it('renders WaitingForShow with Arm device button and Start Showtime', async () => {
    const onArmDevice = vi.fn().mockResolvedValue('active');
    const onStartShow = vi.fn().mockResolvedValue(undefined);

    render(
      <WaitingForShow
        showTitle="RitualBox Live"
        contentVersion={2}
        songCount={5}
        connectionState="connected"
        followState="following"
        liveStatus="idle"
        presence={[{ deviceId: 'd1', isOnline: true }]}
        canControlShow={true}
        isArmed={false}
        isFullscreen={false}
        wakeLockStatus="released"
        hasCachedSnapshot={true}
        theme="dark"
        onArmDevice={onArmDevice}
        onStartShow={onStartShow}
      />
    );

    const armBtn = screen.getByRole('button', { name: /Arm device \/ Enter Fullscreen/i });
    fireEvent.click(armBtn);
    await waitFor(() => expect(onArmDevice).toHaveBeenCalled());

    const startBtn = screen.getByRole('button', { name: /Start Showtime/i });
    fireEvent.click(startBtn);
    await waitFor(() => expect(onStartShow).toHaveBeenCalled());
  });

  it('renders ShowHeader with All Synced, song navigation, Cue popover, and no controller crown monitor', async () => {
    const onOpenSettings = vi.fn();
    const onNextSong = vi.fn();
    const onSendCue = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <ShowHeader
          songTitle="गणपती वंदना"
          songIndex={0}
          songCount={2}
          contentVersion={1}
          connectionState="connected"
          followState="following"
          lastPositionAttribution={{
            source: 'controller',
            requestedByUserId: 'u2',
            requestedByName: 'Meera',
            updatedAt: new Date().toISOString(),
          }}
          presence={[]}
          theme="dark"
          onNextSong={onNextSong}
          onSendCue={onSendCue}
          onOpenSettings={onOpenSettings}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('All Synced')).toBeTruthy();
    expect(screen.getByText('Synced by Meera')).toBeTruthy();
    expect(screen.queryByText(/Controller \(You\)|Ctrl:/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Next song/i }));
    expect(onNextSong).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Open cue sender/i }));
    fireEvent.click(screen.getByText('हळू'));
    await waitFor(() => {
      expect(onSendCue).toHaveBeenCalledWith(expect.objectContaining({ text: 'हळू' }));
    });

    fireEvent.click(screen.getByRole('button', { name: /Open show settings/i }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('renders SettingsDrawer without controller monitor and requires guarded confirmation to exit', () => {
    const onExitShowMode = vi.fn();
    const onSetTheme = vi.fn();

    render(
      <SettingsDrawer
        open={true}
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
        wakeLockStatus="active"
        isFullscreen={false}
        isAdmin={true}
        connectionState="connected"
        onSetTheme={onSetTheme}
        onExitShowMode={onExitShowMode}
      />
    );

    expect(screen.getByText(/Everyone in this group has live scroll sync access/i)).toBeTruthy();
    expect(screen.queryByText(/Controller Lease|Take Control|Hand Off Control/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Light/i }));
    expect(onSetTheme).toHaveBeenCalledWith('light');

    const exitBtn = screen.getByRole('button', { name: /Exit Show Mode/i });
    fireEvent.click(exitBtn);
    expect(onExitShowMode).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: /Confirm: Exit Show Mode to Lobby/i });
    fireEvent.click(confirmBtn);
    expect(onExitShowMode).toHaveBeenCalledTimes(1);
  });

  it('renders ShowModePage cleanly without a Next Line bottom bar', () => {
    useAuthStore.setState({ user: { id: 'u1', name: 'Meera' }, isAuthenticated: true });
    useShowStore.setState({
      activeShow: { id: 'show-1', title: 'Test Show', songs: SAMPLE_SONGS },
      preparedShow: {
        snapshot: { showId: 'show-1', title: 'Test Show', contentVersion: 1, songs: SAMPLE_SONGS },
        showPass: { raw: { role: 'singer' } },
      },
      loadPreparedShow: vi.fn().mockResolvedValue(null),
      fetchShow: vi.fn().mockResolvedValue(null),
      prepareDevice: vi.fn().mockResolvedValue(null),
    });
    useLiveStore.setState({
      showId: 'show-1',
      status: 'live',
      connectionState: 'connected',
      followState: 'following',
      songId: 'song-1',
      blockId: 'b3',
      seq: 1,
      presence: [{ userId: 'u1', deviceId: 'd1', role: 'singer', isOnline: true }],
      connectToShow: vi.fn().mockResolvedValue(undefined),
    });

    render(
      <MemoryRouter initialEntries={['/shows/show-1/live']}>
        <Routes>
          <Route path="/shows/:showId/live" element={<ShowModePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText(/Next Line/i)).toBeNull();
    expect(screen.queryByText(/Artist Sync-Scroll/i)).toBeNull();
    expect(screen.getByText('All Synced')).toBeTruthy();
  });
});
