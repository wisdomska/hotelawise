// Check-in and check-out times as Settings stores them: "HH:MM", or "anytime"
// for check-in when the desk takes arrivals around the clock (D-71).

export const ANYTIME = 'anytime';
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isAnytime = (v: string | null | undefined) => v === ANYTIME;
export const isClock = (v: string) => CLOCK.test(v);

/** "14:00" → "2pm", "12:30" → "12:30pm". */
export function clockLabel(v: string): string {
  if (!isClock(v)) return v;
  const [h, m] = v.split(':').map(Number) as [number, number];
  const hour = h % 12 || 12;
  const ampm = h < 12 ? 'am' : 'pm';
  if (h === 12 && m === 0) return '12 noon';
  if (h === 0 && m === 0) return 'midnight';
  return m ? `${hour}:${String(m).padStart(2, '0')}${ampm}` : `${hour}${ampm}`;
}

/** "Check-in from 2pm, check-out by 12 noon." or "Check in any time, check out by 12 noon." */
export function stayTimesLine(checkIn: string, checkOut: string): string {
  const out = `check-out by ${clockLabel(checkOut)}`;
  return isAnytime(checkIn) ? `Check in any time, ${out}.` : `Check-in from ${clockLabel(checkIn)}, ${out}.`;
}

/** The dropdown's choices: any time (check-in only), then every half hour. */
export function timeOptions(opts: { anytime?: boolean; current?: string } = {}): { value: string; label: string }[] {
  const list: { value: string; label: string }[] = [];
  if (opts.anytime) list.push({ value: ANYTIME, label: 'Any time (24 hours)' });
  for (let h = 0; h < 24; h++)
    for (const m of [0, 30]) {
      const v = `${String(h).padStart(2, '0')}:${m ? '30' : '00'}`;
      list.push({ value: v, label: `${v} · ${clockLabel(v)}` });
    }
  if (opts.current && !list.some((o) => o.value === opts.current)) list.push({ value: opts.current, label: opts.current });
  return list;
}
