import { Wifi, WifiOff, RefreshCw, Radio, EyeOff } from 'lucide-react';

export function ConnectionBadge({ connectionState = 'disconnected', followState = null, compact = false }) {
  const getMeta = () => {
    if (connectionState === 'disconnected' || followState === 'offline') {
      return {
        label: 'Offline',
        icon: WifiOff,
        classes: 'bg-red-500/15 text-red-300 border-red-500/30',
        dot: 'bg-red-400',
      };
    }
    if (connectionState === 'reconnecting' || connectionState === 'connecting' || followState === 'catching_up') {
      return {
        label: connectionState === 'connecting' ? 'Connecting' : 'Catching up',
        icon: RefreshCw,
        spin: true,
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dot: 'bg-amber-400',
      };
    }
    if (followState === 'detached') {
      return {
        label: 'Live-Detached',
        icon: EyeOff,
        classes: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        dot: 'bg-sky-400',
      };
    }
    if (followState === 'following') {
      return {
        label: 'Live-Following',
        icon: Radio,
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        dot: 'bg-emerald-400',
      };
    }
    return {
      label: 'Connected',
      icon: Wifi,
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      dot: 'bg-emerald-400',
    };
  };

  const meta = getMeta();
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${meta.classes} ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-xs sm:text-sm'
      }`}
      role="status"
      aria-label={`Connection status: ${meta.label}`}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      <Icon className={`h-3.5 w-3.5 ${meta.spin ? 'animate-spin' : ''}`} />
      <span>{meta.label}</span>
    </span>
  );
}
