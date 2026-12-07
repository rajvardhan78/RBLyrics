import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  findNextLinePosition,
  findNextSectionPosition,
  findNextSongPosition,
  sanitizeInlineHtml,
} from '../showStyles';
import { CueStrip } from '../CueStrip';
import { ScrollDashesRail } from '../ScrollDashesRail';
import { LyricsReader } from '../LyricsReader';
import { ControllerBar } from '../ControllerBar';
import { SettingsDrawer } from '../SettingsDrawer';
import { WaitingForShow } from '../WaitingForShow';
import { ShowHeader } from '../ShowHeader';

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
      { id: 'b6', type: 'line', text: 'सुखकर्ता दुखहर्ता वार्ता विघ्नाची', style: { size: 'L', bold: false, color: 'default', align: 'left' } },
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
    // From b3 -> skips spacer b4 -> lands on b5
    expect(findNextLinePosition(SAMPLE_SONGS, 'song-1', 'b3', 1)).toEqual({
      songId: 'song-1',
      blockId: 'b5',
    });

    // From last block of song-1 -> wraps to first navigable block of song-2
    expect(findNextLinePosition(SAMPLE_SONGS, 'song-1', 'b6', 1)).toEqual({
      songId: 'song-2',
      blockId: 'b7',
    });

    // Next section from b3 -> lands on b5 (अंतरा)
    expect(findNextSectionPosition(SAMPLE_SONGS, 'song-1', 'b3', 1)).toEqual({
      songId: 'song-1',
      blockId: 'b5',
    });

    // Next song from song-1 -> lands on b7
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
        followState="following"
        isDetached={false}
        lastUserInteractionAt={0}
        canControlShow={false}
        artistSyncScroll={false}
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

  it('renders CueStrip with 3x flash animation and respects expiry & targeting', () => {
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

    // Expired cue hides automatically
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

  it('supports Singer local tap -> Sync everyone here AND Artist Sync-Scroll mode', async () => {
    const onDetachLocally = vi.fn();
    const onRequestSharedPosition = vi.fn().mockResolvedValue(undefined);
    const onJumpToLive = vi.fn();

    render(
      <LyricsReader
        songs={SAMPLE_SONGS}
        liveSongId="song-1"
        liveBlockId="b3"
        connectionState="connected"
        followState="following"
        isDetached={false}
        lastUserInteractionAt={0}
        canControlShow={false}
        artistSyncScroll={false}
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
        onDetachLocally={onDetachLocally}
        onJumpToLive={onJumpToLive}
        onRequestSharedPosition={onRequestSharedPosition}
      />
    );

    // Devanagari test string renders with lang="mr"
    const devanagariLine = screen.getByText('क्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ');
    expect(devanagariLine.closest('[lang="mr"]')).toBeTruthy();

    // Tapping a different line detaches locally and reveals "Sync everyone here" + "Jump to live"
    const targetLine = screen.getByText('सुखकर्ता दुखहर्ता वार्ता विघ्नाची');
    fireEvent.click(targetLine);

    expect(onDetachLocally).toHaveBeenCalledWith(false);
    const syncAllBtn = screen.getByRole('button', { name: /Sync everyone here/i });
    expect(syncAllBtn).toBeTruthy();
    fireEvent.click(syncAllBtn);
    await waitFor(() => {
      expect(onRequestSharedPosition).toHaveBeenCalledWith('song-1', 'b6');
    });

    // Tap again to test Jump to live
    fireEvent.click(targetLine);
    const jumpBtn = screen.getByRole('button', { name: /Jump to live/i });
    fireEvent.click(jumpBtn);
    expect(onJumpToLive).toHaveBeenCalled();
  });

  it('renders WaitingForShow with Arm device button and Start Showtime for controller', async () => {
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

  it('shows attribution badge and opens settings via accessible corner trigger in ShowHeader', () => {
    const onOpenSettings = vi.fn();
    render(
      <MemoryRouter>
        <ShowHeader
          songTitle="गणपती वंदना"
          songIndex={0}
          songCount={2}
          contentVersion={1}
          connectionState="connected"
          followState="following"
          controllerUserName="Raj"
          isActiveController={true}
          isAdmin={true}
          lastPositionAttribution={{
            source: 'shared_request',
            requestedByUserId: 'u2',
            requestedByName: 'Meera',
            updatedAt: new Date().toISOString(),
          }}
          theme="dark"
          onOpenSettings={onOpenSettings}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Synced by Meera')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open show settings/i }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('renders ControllerBar with 48px stage controls and Artist Sync-Scroll toggle', () => {
    const onToggleArtistSyncScroll = vi.fn();
    const onArtistNextLine = vi.fn();

    const { rerender } = render(
      <ControllerBar
        canControlShow={false}
        artistSyncScroll={false}
        connectionState="connected"
        onToggleArtistSyncScroll={onToggleArtistSyncScroll}
      />
    );

    const toggle = screen.getByRole('button', { name: /Artist Sync-Scroll: OFF/i });
    fireEvent.click(toggle);
    expect(onToggleArtistSyncScroll).toHaveBeenCalledWith(true);

    rerender(
      <ControllerBar
        canControlShow={false}
        artistSyncScroll={true}
        connectionState="connected"
        onToggleArtistSyncScroll={onToggleArtistSyncScroll}
        onArtistNextLine={onArtistNextLine}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Next \(Sync All\)/i }));
    expect(onArtistNextLine).toHaveBeenCalled();
  });

  it('requires guarded confirmation to exit Show Mode in SettingsDrawer', () => {
    const onExitShowMode = vi.fn();
    const onSetTheme = vi.fn();

    render(
      <SettingsDrawer
        open={true}
        theme="dark"
        lyricFontSize={30}
        fontFamily="noto"
        autoCatchUpDelaySec={10}
        wakeLockStatus="active"
        isFullscreen={false}
        isAdmin={true}
        isActiveController={true}
        canControlShow={true}
        connectionState="connected"
        presence={[]}
        onSetTheme={onSetTheme}
        onExitShowMode={onExitShowMode}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Light/i }));
    expect(onSetTheme).toHaveBeenCalledWith('light');

    // First tap arms confirm; second tap actually exits
    const exitBtn = screen.getByRole('button', { name: /Exit Show Mode/i });
    fireEvent.click(exitBtn);
    expect(onExitShowMode).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: /Confirm: Exit Show Mode to Lobby/i });
    fireEvent.click(confirmBtn);
    expect(onExitShowMode).toHaveBeenCalledTimes(1);
  });
});
