/**
 * scheduleUtils - Compute next scheduled sprinkler zone run time.
 */

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Compute the next upcoming zone schedule occurrence.
 * @param {object} zones - Zone configs keyed by zone number (1-4), each with { days[], startTime }
 * @returns {{ zone: number, date: Date, formatted: string } | null}
 */
export function getNextSchedule(zones) {
  const now = new Date();
  let best = null;

  for (let z = 1; z <= 4; z++) {
    const zone = zones[z];
    if (!zone || !zone.days || zone.days.length === 0 || !zone.startTime) continue;

    const [hours, minutes] = zone.startTime.split(':').map(Number);

    for (const dayIndex of zone.days) {
      // Find the next occurrence of this weekday at the given time
      const next = nextDayAtTime(now, dayIndex, hours, minutes);
      if (next && (!best || next < best.date)) {
        best = { zone: z, date: next };
      }
    }
  }

  if (!best) return null;

  // Format: "Next: M/D/YY @ h:mma"
  const d = best.date;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const year = String(d.getFullYear()).slice(2);
  const hour12 = d.getHours() % 12 || 12;
  const ampm = d.getHours() < 12 ? 'am' : 'pm';
  const mins = String(d.getMinutes()).padStart(2, '0');
  const formatted = `Next: ${month}/${day}/${year} @ ${hour12}:${mins}${ampm}`;

  return { zone: best.zone, date: best.date, formatted };
}

/**
 * Find the next occurrence of a given day-of-week at a specific time,
 * relative to `now`.
 */
function nextDayAtTime(now, targetDayIndex, hours, minutes) {
  const currentDay = now.getDay(); // 0=Sun, 6=Sat
  let daysUntil = targetDayIndex - currentDay;
  if (daysUntil < 0) daysUntil += 7;
  if (daysUntil === 0) {
    // Same day — check if the time has already passed
    const candidate = new Date(now);
    candidate.setHours(hours, minutes, 0, 0);
    if (candidate > now) return candidate;
    // Otherwise, next week
    daysUntil = 7;
  }

  const result = new Date(now);
  result.setDate(result.getDate() + daysUntil);
  result.setHours(hours, minutes, 0, 0);
  return result;
}