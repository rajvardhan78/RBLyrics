import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { formatJoinCodeInput } from '../pages/GroupsPage';
import { GuidePage } from '../pages/GuidePage';
import { LoginPage } from '../pages/LoginPage';
import { ReadyBoardPage } from '../pages/ReadyBoardPage';
import { normalizeNfc } from '../services/auth';
import { showHub } from '../services/signalr';
import { DEFAULT_CHECKLIST, isChecklistComplete } from '../stores/showStore';
import { useLiveStore } from '../stores/liveStore';

describe('Sangat Live Web Shell', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('formats 10-character join codes as xxx-xxxx-xxx', () => {
    expect(formatJoinCodeInput('abc')).toBe('abc');
    expect(formatJoinCodeInput('abcdefg')).toBe('abc-defg');
    expect(formatJoinCodeInput('ABCDEFGHJK')).toBe('abc-defg-hjk');
    expect(formatJoinCodeInput('abc-defg-hjk-extra')).toBe('abc-defg-hjk');
  });

  it('normalizes Devanagari to NFC while preserving ZWJ and ZWNJ', () => {
    const zwj = '\u200D';
    const zwnj = '\u200C';
    const input = `क्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ ${zwj} ${zwnj}`;
    const out = normalizeNfc(input);
    expect(out).toContain(zwj);
    expect(out).toContain(zwnj);
    // Decomposed NFD Devanagari (e.g. \u0915\u094D\u0937) + nukta form
    const nfd = 'क\u093C'; // ka + nukta
    expect(normalizeNfc(nfd)).toBe(nfd.normalize('NFC'));
  });

  it('validates 7-item pre-show checklist completeness', () => {
    expect(Object.keys(DEFAULT_CHECKLIST)).toHaveLength(7);
    expect(isChecklistComplete(DEFAULT_CHECKLIST)).toBe(false);
    const partial = { ...DEFAULT_CHECKLIST, dnd: true, batteryOver50: true };
    expect(isChecklistComplete(partial)).toBe(false);
    const complete = Object.fromEntries(Object.keys(DEFAULT_CHECKLIST).map((k) => [k, true]));
    expect(isChecklistComplete(complete)).toBe(true);
  });

  describe('liveStore state & navigation triggers', () => {
    beforeEach(() => {
      useLiveStore.setState({
        showId: null,
        seq: 0,
        status: 'idle',
        autoNavigateTarget: null,
        isDetached: false,
      });
    });

    it('tracks detached and jumpToLive states', () => {
      useLiveStore.setState({ connectionState: 'connected' });
      useLiveStore.getState().detachLocally(false);
      expect(useLiveStore.getState().isDetached).toBe(true);
      expect(useLiveStore.getState().followState).toBe('detached');

      useLiveStore.getState().jumpToLive();
      expect(useLiveStore.getState().isDetached).toBe(false);
      expect(useLiveStore.getState().followState).toBe('following');
    });

    it('passes blockProgress, scrollProgress, and senderDeviceId in setPosition', async () => {
      const spy = vi.spyOn(showHub, 'setPosition').mockResolvedValue(undefined);
      useLiveStore.setState({ showId: 'show-1', controllerEpoch: 0 });
      await useLiveStore.getState().setPosition('song-1', 'blk-2', 0.42, 0.75);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          showId: 'show-1',
          songId: 'song-1',
          blockId: 'blk-2',
          blockProgress: 0.42,
          scrollProgress: 0.75,
        })
      );
      expect(spy.mock.calls[0][0].senderDeviceId).toBeTruthy();
    });
  });

  it('renders GuidePage with hosting, device, stanza editor, and show mode tabs', () => {
    render(
      React.createElement(MemoryRouter, null, React.createElement(GuidePage))
    );
    expect(screen.getByText(/Hosting & Usage Guide/i)).toBeTruthy();
    expect(screen.getByText(/Local Mode \(Sangat Host on Laptop\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Stanza Editor/i }));
    expect(screen.getByText(/Enter vs Shift\+Enter/i)).toBeTruthy();
    expect(screen.getByText(/Auto Cue Sequence/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Show Mode & Sync/i }));
    expect(screen.getByText(/Everyone Syncs Smoothly/i)).toBeTruthy();
    expect(screen.getByText('AUTO CUE')).toBeTruthy();
  });

  it('renders LoginPage with password-protected Dev Admin and Name-only form (no email field)', () => {
    render(
      React.createElement(MemoryRouter, null, React.createElement(LoginPage))
    );
    expect(screen.getByText(/Continue as Dev Admin \(Raj\)/i)).toBeTruthy();
    expect(screen.getByLabelText(/Your Name/i)).toBeTruthy();
    expect(screen.queryByPlaceholderText(/ritualbox\.local/i)).toBeNull();
  });

  it('renders ReadyBoardPage without controller assignment monitor', () => {
    render(
      React.createElement(MemoryRouter, null, React.createElement(ReadyBoardPage))
    );
    expect(
      screen.getByText(/Everyone in the group has live scroll sync access during Showtime\./i)
    ).toBeTruthy();
    expect(screen.queryByText(/Assign Active Controller/i)).toBeNull();
    expect(screen.queryByText(/Take Control Here/i)).toBeNull();
  });
});
