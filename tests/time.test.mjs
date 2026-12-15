import test from 'node:test';
import assert from 'node:assert/strict';
import {localAt, daySlots, offsetText, inHours, buildSchedule, suggestions, calendar, shiftDay} from '../src/time.js';

test('local date arithmetic works over leaps and year boundaries',()=>{
  assert.equal(shiftDay('2024-02-28',1),'2024-02-29');
  assert.equal(shiftDay('2026-01-01',-1),'2025-12-31');
  assert.throws(()=>shiftDay('2025-02-29',1));
});
test('local dates and non-hour time zone offsets',()=>{
  const time = Date.parse('2025-04-02T21:45Z');
  const jakarta = localAt(time,'Asia/Jakarta');
  assert.equal(jakarta.time,'04:45');
  assert.equal(jakarta.date,'2025-04-03');
  assert.equal(offsetText(localAt(time,'Asia/Kathmandu').offset),'UTC+5:45');
  assert.equal(offsetText(-210),'UTC−3:30');
});
test('spring and autumn clock changes are respected',()=>{
  const london = 'Europe/London';
  const spring = daySlots('2025-03-30',london);
  const fall = daySlots('2025-10-26',london);
  assert.equal(spring.length,92);
  assert.equal(fall.length,100);
  assert.equal(localAt(spring[4],london).time,'02:00');
  assert.equal(localAt(fall[4],london).time,localAt(fall[8],london).time);
  assert.notEqual(localAt(fall[4],london).offset,localAt(fall[8],london).offset);
  assert.equal(daySlots('2025-04-06','Australia/Lord_Howe').length,98);
});
test('overnight, all-day and end-exclusive work hours',()=>{
  assert.equal(inHours(40,{from:1260,to:480}),true);
  assert.equal(inHours(480,{from:1260,to:480}),false);
  assert.equal(inHours(500,{from:0,to:0}),true);
});
test('entire meeting must fit each workday, including across midnight',()=>{
  const cities = ['Asia/Jakarta','Europe/London'].map(zone=>({zone,from:540,to:1080}));
  const plan = buildSchedule('2026-01-03',cities,60);
  assert.equal(plan.slots[68].count,2);
  assert.equal(plan.slots[69].count,1);
  assert.deepEqual(suggestions(plan.slots).map(s=>s.index).sort(),[64,65,66,67,68]);
  assert.equal(plan.rows[0].cells[98].date,'2026-01-04');
  assert.throws(()=>buildSchedule('2026-01-03',cities,14));
});
test('closest options still work when schedules do not intersect',()=>{
  const cities = ['Asia/Jakarta','America/New_York'].map(zone=>({zone,from:540,to:1020}));
  const options = suggestions(buildSchedule('2026-01-03',cities,60).slots);
  assert.ok(options.every(s=>s.count===1));
  assert.equal(new Set(options.map(s=>s.instant)).size,5);
});
test('calendar escapes and folds UTF-8, uses UTC across midnight',()=>{
  const data = calendar({title:'Brief, test;\n' + '🟢'.repeat(60),description:'Hello\\there',start:Date.parse('2026-01-03T23:45Z'),duration:30,uid:'test'});
  assert.match(data,/DTEND:20260104T001500Z/);
  assert.ok(data.includes('SUMMARY:Brief\\, test\\;\\n'));
  assert.ok(data.includes('DESCRIPTION:Hello\\\\there'));
  assert.ok(data.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert.ok(data.endsWith('END:VCALENDAR\r\n'));
});
