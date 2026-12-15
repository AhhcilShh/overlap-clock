import { localAt, offsetText, pad, shiftDay, buildSchedule, suggestions, calendar } from './time.js';

const $ = selector => document.querySelector(selector);
const presets = [
  'Asia/Jakarta','Asia/Singapore','Asia/Makassar','Asia/Jayapura','Asia/Tokyo','Asia/Shanghai',
  'Asia/Kolkata','Asia/Dubai','Australia/Sydney','Europe/London','Europe/Paris','Europe/Berlin',
  'America/New_York','America/Los_Angeles','America/Chicago','America/Sao_Paulo','Africa/Nairobi','UTC'
];
const zones = [...new Set([...presets, ...(Intl.supportedValuesOf?.('timeZone') || [])])].filter(zone => {
  try { localAt(Date.now(), zone); return true; } catch { return false; }
});
const cityName = zone => zone.split('/').at(-1).replaceAll('_',' ');
const defaults = ['Asia/Jakarta','Asia/Dubai','Europe/London'].map(zone => ({zone, from: 540, to: 1080}));
const storageKey = 'overlap-clock-v1';
let cities = defaults;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved) && saved.length && saved.length <= 8 &&
      new Set(saved.map(c => c.zone)).size === saved.length &&
      saved.every(c => zones.includes(c.zone) && [c.from, c.to].every(n =>
        Number.isInteger(n) && n >= 0 && n < 1440 && n % 30 === 0))) cities = saved;
} catch { /* Storage is optional. */ }

const dayInput = $('#day'), startInput = $('#start'), durationInput = $('#duration');
const dialog = $('#dialog'), content = $('#content');
let schedule, selected, day, duration, noticeTimer;
const clock = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const prettyDay = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'
});
function say(text) {
  clearTimeout(noticeTimer);
  $('#notice').hidden = false;
  $('#notice').textContent = text;
  noticeTimer = setTimeout(() => { $('#notice').hidden = true; }, 4000);
}

function now() { $('#live').textContent = new Date().toISOString().slice(11,19); }
now();
setInterval(now, 1000);

function reset(date, wanted) {
  if (date < dayInput.min || date > dayInput.max) {
    dayInput.value = day;
    say('Choose a date from 2000 to 2099.');
    return;
  }
  const nextDuration = Number(durationInput.value);
  let next;
  try { next = buildSchedule(date, cities, nextDuration); }
  catch (err) { dayInput.value = day; say(err.message); return; }
  day = dayInput.value = date;
  duration = nextDuration;
  schedule = next;
  const anchor = cityName(cities[0].zone);
  $('#anchor-label').textContent = 'Start in ' + anchor;
  $('#anchor').textContent = 'Timeline in ' + anchor;
  $('#prev').disabled = day === dayInput.min;
  $('#next').disabled = day === dayInput.max;
  $('#add').disabled = cities.length >= 8;
  const labels = schedule.rows[0].cells.slice(0, schedule.slots.length);
  const counts = new Map();
  labels.forEach(c => counts.set(c.time, (counts.get(c.time) || 0) + 1));
  const label = i => labels[i].time + (counts.get(labels[i].time) > 1 ? ' ' + offsetText(labels[i].offset) : '');
  startInput.replaceChildren(...schedule.slots.map(({index}) => new Option(label(index), index)));
  const picks = suggestions(schedule.slots);
  const best = picks[0].count;
  $('#ranking').textContent = best === cities.length ? 'Shared hours' : 'Closest matches';
  $('#match-note').textContent = best === cities.length ? 'All locations are working.' :
    `At most ${best} of ${cities.length} locations can attend within hours.`;
  $('#suggestions').innerHTML = picks.map(s =>
    `<button data-pick="${s.index}">${label(s.index)}</button>`).join('');
  drawGrid();
  const wantedIndex = typeof wanted === 'string'
    ? labels.findIndex(c => c.time === wanted)
    : schedule.slots.findIndex(s => s.instant === wanted);
  select(wantedIndex >= 0 ? wantedIndex : picks[0].index, true);
}

function drawGrid() {
  const {rows, slots} = schedule;
  const scale = slots.map(({index}) => {
    const local = rows[0].cells[index];
    return `<span>${local.minutes % 120 === 0 ? local.time.slice(0,2) : ''}</span>`;
  }).join('');
  $('#board').innerHTML = `<div class="axis"><div class="location label">Local time</div><div class="scale">${scale}</div></div>` +
    rows.map(({city,cells},row) => {
      const name = cityName(city.zone);
      const blocks = slots.map(({index}) => {
        const c = cells[index];
        const state = c.working ? 'work' : c.minutes < 420 || c.minutes >= 1260 ? 'night' : 'free';
        const description = name + ' · ' + prettyDay(c.date) + ' · ' + c.time + ' · ' + offsetText(c.offset);
        return `<span class="tile ${state}${index % 4 ? '' : ' hour'}" data-slot="${index}" title="${description}"></span>`;
      }).join('');
      return `<div class="city">
        <div class="location">
          <div class="place">
            <strong>${name}</strong><small class="offset"></small>
          </div>
          <div class="when"><strong></strong><small></small></div>
          <button class="edit" aria-label="Edit ${name}" title="Set work hours or remove city" data-edit="${row}">•••</button>
        </div>
        <div class="strip" tabindex="0" role="slider" aria-label="Start time in ${name}" aria-valuemin="0"
          aria-valuemax="${slots.length - 1}" data-row="${row}">${blocks}</div>
      </div>`;
    }).join('');
}

function localRange(row) {
  const start = row.cells[selected], end = row.cells[selected + schedule.length];
  const crosses = start.date !== end.date;
  const changed = start.offset !== end.offset;
  return `${start.time}${changed ? ' ' + offsetText(start.offset) : ''} – ${crosses ? prettyDay(end.date) + ' ' : ''}${end.time} ${offsetText(end.offset)}`;
}

function select(index, center = false) {
  selected = index;
  startInput.value = String(index);
  const slot = schedule.slots[index];
  const last = index + schedule.length - 1;
  const missing = [];
  $('#manual').hidden = true;
  document.querySelectorAll('.city').forEach((element, rowIndex) => {
    const row = schedule.rows[rowIndex], start = row.cells[index], city = row.city;
    const label = cityName(city.zone);
    const active = slot.available[rowIndex];
    if (!active) missing.push(label);
    element.classList.toggle('unavailable', !active);
    element.querySelector('.offset').textContent = offsetText(start.offset);
    element.querySelector('.when strong').textContent = start.time;
    element.querySelector('.when small').textContent = prettyDay(start.date);
    const strip = element.querySelector('.strip');
    strip.setAttribute('aria-valuenow', index);
    strip.setAttribute('aria-valuetext', prettyDay(start.date) + ', ' + localRange(row) +
      (active ? ', working hours' : ', outside working hours'));
    strip.querySelectorAll('.tile').forEach((tile, i) => {
      tile.classList.toggle('chosen', i >= index && i <= last);
      tile.classList.toggle('begin', i === index);
      tile.classList.toggle('last', i === last);
    });
  });
  document.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.pick) === index));
  const first = schedule.rows[0];
  $('#summary-title').textContent = prettyDay(day) + ' ' + day.slice(0,4) + ' · ' + cityName(first.city.zone);
  $('#summary').textContent = localRange(first);
  $('#availability').textContent = missing.length ? 'Outside work hours in ' + missing.join(', ') :
    'Within work hours for everyone';
  if (center || $('#scroll').scrollWidth > $('#scroll').clientWidth) {
    const strip = $('.strip'), scroll = $('#scroll');
    const visible = scroll.clientWidth - $('.city .location').offsetWidth;
    const x = (index + schedule.length / 2) / schedule.slots.length * strip.clientWidth;
    if (center || x < scroll.scrollLeft || x > scroll.scrollLeft + visible) {
      scroll.scrollLeft = Math.max(0, x - visible / 2);
    }
  }
}

function moveTo(date) { reset(date, schedule.rows[0].cells[selected].time); }
dayInput.onchange = () => moveTo(dayInput.value);
$('#prev').onclick = () => moveTo(shiftDay(day, -1));
$('#next').onclick = () => moveTo(shiftDay(day, 1));
durationInput.onchange = () => reset(day, schedule.slots[selected].instant);
startInput.onchange = () => select(Number(startInput.value), true);
$('#suggestions').onclick = event => {
  if (event.target.dataset.pick !== undefined) select(Number(event.target.dataset.pick), true);
};
$('#board').onclick = event => {
  const {slot, edit} = event.target.dataset;
  if (slot !== undefined) select(Number(slot));
  if (edit !== undefined) editCity(Number(edit));
};
$('#board').onkeydown = event => {
  if (!event.target.matches('.strip')) return;
  const end = schedule.slots.length - 1;
  const steps = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1, PageUp:4, PageDown:-4, Home:-selected, End:end-selected };
  if (Object.hasOwn(steps, event.key)) {
    event.preventDefault();
    select(Math.min(end, Math.max(0, selected + steps[event.key])));
  }
};

function openDialog(title, html) {
  $('#heading').textContent = title;
  content.innerHTML = html;
  dialog.showModal();
}
$('#close').onclick = () => dialog.close();
$('#help').onclick = () => openDialog('How it works', `
  <p>The first city sets the date and time across the top. Click any colored block to choose a time, or focus a row and use the arrow keys in 15-minute steps.</p>
  <p>Choose ••• beside a city to edit working hours, move it to the top or remove it. Each schedule repeats daily, including weekends. Night runs from 21:00 to 07:00 outside working hours.</p>
  <p>Suggestions favor times when the whole meeting fits everyone's workday. The calendar file stores the exact UTC time. Import it into your calendar to invite people.</p>`);

function changeCities(next) {
  const instant = schedule.slots[selected].instant;
  const nextDay = localAt(instant, next[0].zone).date;
  if (nextDay < dayInput.min || nextDay > dayInput.max) {
    $('#dialog-note').textContent = 'Change the meeting date before moving to this time zone.';
    return;
  }
  cities = next;
  dialog.close();
  reset(nextDay, instant);
  try { localStorage.setItem(storageKey, JSON.stringify(cities)); }
  catch { say('City settings will only last until you reload.'); }
}
$('#add').onclick = () => {
  openDialog('Add a city', `
    <label>City or time zone<input type="search" id="search" placeholder="Search Singapore, Tokyo…" autocomplete="off" autofocus></label>
    <p id="dialog-note">Choose the nearest matching time zone. Up to eight cities.</p>
    <div id="options"></div>`);
  const list = $('#options');
  function filter() {
    const query = $('#search').value.trim().replaceAll('_',' ').toLowerCase();
    const matches = zones.filter(z => !cities.some(c => c.zone === z) && z.replaceAll('_',' ').toLowerCase().includes(query));
    list.innerHTML = matches.map(zone =>
      `<button data-zone="${zone}"><strong>${cityName(zone)}</strong><small>${zone}</small></button>`).join('') ||
      '<p>No matches. Try a nearby city in the same time zone.</p>';
  }
  $('#search').oninput = filter;
  list.onclick = event => {
    const zone = event.target.closest('button')?.dataset.zone;
    if (zone) changeCities([...cities, {zone, from: 540, to: 1080}]);
  };
  filter();
};
function editCity(index) {
  const city = cities[index];
  openDialog(cityName(city.zone), `
    <p>${city.zone} · Daily work hours in local time</p>
    <div class="times"><label>From<select id="from"></select></label><label>Until<select id="to"></select></label></div>
    <p id="dialog-note">An earlier end means an overnight shift. Equal times mean all day.</p>
    <div class="actions"><button class="primary" id="save">Save hours</button>
      ${index ? '<button id="first">Set as first city</button>' : ''}
      ${cities.length > 1 ? '<button id="remove">Remove city</button>' : ''}
    </div>`);
  for (const key of ['from','to']) {
    const field = $('#' + key);
    field.replaceChildren(...Array.from({length:48},(_,i) => new Option(clock(i * 30), i * 30)));
    field.value = city[key];
  }
  const rest = cities.filter((_,i) => i !== index);
  const edited = () => ({zone: city.zone, from: Number($('#from').value), to: Number($('#to').value)});
  $('#save').onclick = () => changeCities(cities.map((v,i) => i === index ? edited() : v));
  if (index) $('#first').onclick = () => changeCities([edited(), ...rest]);
  if (rest.length) $('#remove').onclick = () => changeCities(rest);
}

function meeting() {
  const title = $('#title').value.trim() || 'Team meeting';
  const description = schedule.rows.map(row => {
    const date = row.cells[selected].date;
    return `${cityName(row.city.zone)} · ${prettyDay(date)} ${date.slice(0,4)} · ${localRange(row)}`;
  }).join('\n');
  return {title, description, duration, start: schedule.slots[selected].instant};
}
$('#title').oninput = () => { $('#manual').hidden = true; };
$('#copy').onclick = async () => {
  const data = meeting();
  const text = data.title + ' (' + data.duration + ' min)\n' + data.description;
  try {
    await navigator.clipboard.writeText(text);
    say('Meeting summary copied.');
  } catch {
    const area = $('#manual');
    area.value = text;
    area.hidden = false;
    area.select();
    say('Copy the selected meeting summary.');
  }
};
$('#download').onclick = () => {
  const uid = (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)) + '@overlap-clock';
  const text = calendar({...meeting(), uid});
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], {type: 'text/calendar;charset=utf-8'}));
  link.href = url;
  link.download = 'meeting-' + day + '.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
};
reset(localAt(Date.now(), cities[0].zone).date);
