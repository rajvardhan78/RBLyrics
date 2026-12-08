import * as signalR from '@microsoft/signalr';
import {
  getApiBaseUrl,
  getDeviceName,
  getLocalDeviceId,
  getPlatform,
  getStoredAuth,
} from './auth';
import { APP_VERSION } from './api';

const RETRY_DELAYS = [0, 500, 1000, 2000, 5000];

function createRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

class ShowHubClient {
  constructor() {
    this.connection = null;
    this.activeShowId = null;
    this.activeShowPass = null;
    this.heartbeatTimer = null;
    this.listeners = new Map();
    this.stateListeners = new Set();
    this.connectionState = 'disconnected'; // disconnected | connecting | connected | reconnecting
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => {
      this.listeners.get(eventName)?.delete(handler);
    };
  }

  onConnectionStateChange(handler) {
    this.stateListeners.add(handler);
    handler(this.connectionState);
    return () => {
      this.stateListeners.delete(handler);
    };
  }

  _emitConnectionState(state) {
    this.connectionState = state;
    for (const cb of this.stateListeners) {
      try {
        cb(state);
      } catch (e) {
        console.error('Connection state listener error:', e);
      }
    }
  }

  _emitEvent(eventName, payload) {
    const handlers = this.listeners.get(eventName);
    if (!handlers) return;
    for (const cb of handlers) {
      try {
        cb(payload);
      } catch (e) {
        console.error(`SignalR handler error for ${eventName}:`, e);
      }
    }
  }

  async connect(showId, showPassToken = null) {
    if (
      this.connection &&
      this.activeShowId === showId &&
      this.connection.state === signalR.HubConnectionState.Connected
    ) {
      return this.connection;
    }

    await this.disconnect();

    this.activeShowId = showId;
    this.activeShowPass = showPassToken;
    this._emitConnectionState('connecting');

    const base = getApiBaseUrl();
    const passQuery = showPassToken ? `?show_pass=${encodeURIComponent(showPassToken)}` : '';
    const hubUrl = `${base}/hubs/show${passQuery}`;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => getStoredAuth().accessToken || '',
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (ctx) => {
          const idx = ctx.previousRetryCount;
          return idx < RETRY_DELAYS.length ? RETRY_DELAYS[idx] : 5000;
        },
      })
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    const serverEvents = [
      'StateSnapshot',
      'PositionChanged',
      'ShowStarted',
      'ShowEnded',
      'CueFlashed',
      'CueCleared',
      'ControllerChanged',
      'PresenceChanged',
      'DeviceReadinessChanged',
      'AccessRevoked',
    ];

    for (const evt of serverEvents) {
      connection.on(evt, (payload) => {
        this._emitEvent(evt, payload);
      });
    }

    connection.onreconnecting(() => {
      this._emitConnectionState('reconnecting');
    });

    connection.onreconnected(async () => {
      this._emitConnectionState('connected');
      if (this.activeShowId) {
        try {
          await this.joinShow(this.activeShowId, this.activeShowPass);
          await this.requestState(this.activeShowId);
        } catch (err) {
          console.error('Rejoin after reconnect failed:', err);
        }
      }
    });

    connection.onclose(() => {
      this._stopHeartbeat();
      this._emitConnectionState('disconnected');
    });

    this.connection = connection;

    try {
      await connection.start();
      this._emitConnectionState('connected');
      await this.joinShow(showId, showPassToken);
      this._startHeartbeat();
      return connection;
    } catch (err) {
      this._emitConnectionState('disconnected');
      throw err;
    }
  }

  async disconnect() {
    this._stopHeartbeat();
    this.activeShowId = null;
    this.activeShowPass = null;
    if (this.connection) {
      const conn = this.connection;
      this.connection = null;
      try {
        await conn.stop();
      } catch {
        // ignore stop errors
      }
    }
    this._emitConnectionState('disconnected');
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    const deviceId = getLocalDeviceId();
    this.heartbeatTimer = setInterval(() => {
      if (
        this.connection?.state === signalR.HubConnectionState.Connected &&
        this.activeShowId
      ) {
        this.heartbeat(this.activeShowId, deviceId).catch(() => {});
      }
    }, 3000);
  }

  _stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  async invoke(method, ...args) {
    if (!this.connection || this.connection.state !== signalR.HubConnectionState.Connected) {
      throw new Error(`SignalR is not connected (cannot invoke ${method})`);
    }
    return this.connection.invoke(method, ...args);
  }

  // 13 Hub Methods matching packages/protocol/protocol.md

  joinShow(showId, showPass = null) {
    return this.invoke('JoinShow', {
      showId,
      deviceId: getLocalDeviceId(),
      deviceName: getDeviceName(),
      platform: getPlatform(),
      appVersion: APP_VERSION,
      showPass: showPass || this.activeShowPass || null,
    });
  }

  requestState(showId) {
    return this.invoke('RequestState', showId);
  }

  startShow(showId) {
    return this.invoke('StartShow', {
      showId,
      requestId: createRequestId(),
    });
  }

  endShow(showId) {
    return this.invoke('EndShow', {
      showId,
      requestId: createRequestId(),
    });
  }

  setPosition({
    showId,
    songId,
    blockId,
    blockProgress = 0,
    scrollProgress = 0,
    senderDeviceId,
    controllerEpoch = 0,
    requestId,
  }) {
    return this.invoke('SetPosition', {
      showId,
      songId,
      blockId,
      blockProgress,
      scrollProgress,
      senderDeviceId: senderDeviceId || getLocalDeviceId(),
      controllerEpoch: controllerEpoch ?? 0,
      requestId: requestId || createRequestId(),
    });
  }

  requestSharedPosition({
    showId,
    songId,
    blockId,
    blockProgress = 0,
    scrollProgress = 0,
    senderDeviceId,
    requestId,
  }) {
    return this.invoke('RequestSharedPosition', {
      showId,
      songId,
      blockId,
      blockProgress,
      scrollProgress,
      senderDeviceId: senderDeviceId || getLocalDeviceId(),
      requestId: requestId || createRequestId(),
    });
  }

  sendCue({ showId, text, icon = null, targetDeviceIds = [], ttlSeconds = 6, controllerEpoch, requestId }) {
    return this.invoke('SendCue', {
      showId,
      text: text.normalize('NFC').slice(0, 48),
      icon,
      targetDeviceIds,
      ttlSeconds,
      controllerEpoch,
      requestId: requestId || createRequestId(),
    });
  }

  clearCue({ showId, controllerEpoch, requestId }) {
    return this.invoke('ClearCue', {
      showId,
      controllerEpoch,
      requestId: requestId || createRequestId(),
    });
  }

  handOffControl({ showId, targetUserId, targetDeviceId, controllerEpoch }) {
    return this.invoke('HandOffControl', {
      showId,
      targetUserId,
      targetDeviceId,
      controllerEpoch,
    });
  }

  assignController({ showId, targetUserId, targetDeviceId }) {
    return this.invoke('AssignController', {
      showId,
      targetUserId,
      targetDeviceId,
    });
  }

  takeControl({ showId, deviceId }) {
    return this.invoke('TakeControl', {
      showId,
      deviceId: deviceId || getLocalDeviceId(),
    });
  }

  heartbeat(showId, deviceId) {
    return this.invoke('Heartbeat', {
      showId,
      deviceId: deviceId || getLocalDeviceId(),
    });
  }

  setDeviceReadiness({
    showId,
    deviceId,
    deviceName,
    platform,
    appVersion,
    contentVersion,
    showPassStatus,
    checklistDone,
    keepAwakeStatus,
  }) {
    return this.invoke('SetDeviceReadiness', {
      showId,
      deviceId: deviceId || getLocalDeviceId(),
      deviceName: deviceName || getDeviceName(),
      platform: platform || getPlatform(),
      appVersion: appVersion || APP_VERSION,
      contentVersion,
      showPassStatus,
      checklistDone,
      keepAwakeStatus,
    });
  }
}

export const showHub = new ShowHubClient();
export { createRequestId };
