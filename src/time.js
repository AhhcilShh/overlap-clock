export const STEP = 15 * 60000;
export const pad = n => String(n).padStart(2, '0');
const formats = new Map();

export function localAt(instant, zone) {
  if (!formats.has(zone)) {
    formats.set(zone, new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }));
  }
  const fields = {};
  for (const {type, value} of formats.get(zone).formatToParts(instant)) fields[type] = value;
  const {year, month, day, hour, minute} = fields;
  const stamp = Date.UTC(+year, +month - 1, +day, +hour, +minute);
  const offset = Math.round((stamp - Math.floor(instant / 60000) * 60000) / 60000);
  return {
    date: `${year}-${month}-${day}`, time: hour + ':' + minute,
    minutes: +hour * 60 + +minute, offset
  };
}

export function offsetText(offset) {
  if (!offset) return 'UTC';
  const m = Math.abs(offset);
  return 'UTC' + (offset < 0 ? '−' : '+') + Math.floor(m / 60) + (m % 60 ? ':' + pad(m % 60) : '');
}

export function shiftDay(date, count) {
  const time = Date.parse(date + 'T00:00:00Z');
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
    throw new RangeError('Choose a valid date.');
  }
  return new Date(time + count * 86400000).toISOString().slice(0,10);
}

// Find the first minute of a local date on the UTC axis. The two boundaries
// move independently, so clock changes produce short or long timelines.
function boundary(day, zone) {
  const midnight = Date.parse(day + 'T00:00:00Z') / 60000;
  let low = midnight - 1440;
  let high = midnight + 1440;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (localAt(mid * 60000, zone).date < day) low = mid + 1;
    else high = mid;
  }
  return low * 60000;
}

export function daySlots(day, zone) {
  const next = shiftDay(day, 1);
  const start = boundary(day, zone);
  const end = boundary(next, zone);
  if (end <= start) throw new RangeError('This date was skipped in this time zone. Choose another day.');
  return Array.from({length: (end - start) / STEP}, (_, i) => start + i * STEP);
}

export function inHours(minutes, {from, to}) {
  return from < to
    ? minutes >= from && minutes < to
    : minutes >= from || minutes < to;
}

export function buildSchedule(day, cities, duration) {
  if (!cities.length || !Number.isInteger(duration) || duration < 15 || duration > 180 || duration % 15) {
    throw new RangeError('Invalid meeting settings.');
  }
  const times = daySlots(day, cities[0].zone);
  const length = duration / 15;
  const rows = cities.map(city => {
    const cells = Array.from({length: times.length + length}, (_,index) => {
      const local = localAt(times[0] + index * STEP, city.zone);
      return {...local, working: inHours(local.minutes, city)};
    });
    return {city, cells};
  });
  const slots = times.map((instant,index) => {
    const available = rows.map(({cells}) => cells.slice(index,index + length).every(c => c.working));
    const count = available.filter(Boolean).length;
    // Prefer people's work periods first, then minimize off-hours minutes
    // and proximity to midnight. This breaks ties gently across continents.
    let offMinutes = 0, distance = 0;
    for (const {cells} of rows) {
      for (const cell of cells.slice(index,index + length)) {
        if (!cell.working) offMinutes += 15;
        distance += Math.abs(cell.minutes + 7.5 - 13 * 60);
      }
    }
    return {instant, index, available, count, offMinutes, distance};
  });
  return {rows, slots, length};
}

export function suggestions(slots, limit = 5) {
  const sorted = [...slots].sort((a,b) => b.count - a.count || a.offMinutes - b.offMinutes ||
    a.distance - b.distance || a.instant - b.instant);
  if (!sorted.length) return [];
  const best = sorted.filter(s => s.count === sorted[0].count);
  const picks = [];
  for (const gap of [4, 2, 1]) {
    for (const slot of best) {
      if (picks.length >= limit) break;
      if (picks.every(p => Math.abs(p.index - slot.index) >= gap)) picks.push(slot);
    }
  }
  return picks;
}

function icsText(value) {
  return value.replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n')
    .replace(/[;,]/g, c => '\\' + c).replace(/[\u0000-\u001f\u007f]/g, '');
}

function fold(line) {
  const encoder = new TextEncoder();
  let output = '', size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) { output += '\r\n '; size = 1; }
    output += char;
    size += bytes;
  }
  return output;
}
const utc = ms => new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/, 'Z');

export function calendar({title, description, start, duration, uid, now = Date.now()}) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Overlap Clock//Meeting planner//EN',
    'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + icsText(uid), 'DTSTAMP:' + utc(now),
    'DTSTART:' + utc(start), 'DTEND:' + utc(start + duration * 60000),
    'SUMMARY:' + icsText(title), 'DESCRIPTION:' + icsText(description),
    'END:VEVENT', 'END:VCALENDAR', ''
  ].map(fold).join('\r\n');
}
