![Overlap Clock](docs/cover.svg)

# Overlap Clock

[Open the meeting planner](https://ahhcilshh.github.io/overlap-clock/)

Find a time that works across cities. Compare local office hours on a synchronized timeline, copy the schedule for a group chat, or save a calendar event. Jakarta, Dubai and London are ready to try on first visit.

## Plan a meeting

1. Choose a date, start time and duration. The first city sets the reference clock.
2. Add up to eight locations. Search by city or time zone. Use the three-dot menu to change work hours, remove a city or choose a different reference clock. A shift ending earlier than it starts runs overnight. Equal start and end times mean all day.
3. Select a suggested start or click the timeline. Keyboard users can focus a row and use arrow keys for 15-minute changes, Page Up / Down for one hour and Home / End to jump to the edges. On smaller screens, scroll the timeline horizontally.
4. Give the meeting a name. **Copy summary** includes local dates and times. **Save .ics** downloads a single UTC calendar event. Import it into a calendar to invite attendees.

Suggestions maximize the number of locations whose work hours cover the entire meeting, then favor fewer minutes outside work hours and times closer to local daytime. If there is no universal overlap, the planner labels the closest matches and flags the affected cities.

## Run locally

Requires Node.js 20 or later. The app and local server have no runtime packages to install.

```bash
git clone https://github.com/AhhcilShh/overlap-clock.git
cd overlap-clock
npm start
```

Visit [127.0.0.1:4173](http://127.0.0.1:4173/). A static host can also serve `index.html`, `favicon.svg` and `src/` directly.

## Tests

Run `npm test` for the dependency-free unit suite. It covers transitions into and out of daylight saving time, half-hour clock changes, date rollover, overnight shifts, matching and calendar serialization.

For the optional browser suite, keep the local server running and open a second terminal in the project directory.

```bash
npm install --no-save --package-lock=false playwright@1.58.0
npx playwright install chromium
npm run test:browser
```

Set `TEST_URL` to test a different deployment. Browser checks exercise the timeline, a real calendar download, clipboard, city settings and small screens.

## Privacy and limits

- Cities and working hours persist in local storage for this browser profile. The meeting title and selected time live only on the open page. The app sends no meeting details to a server. Clipboard and exported files contain the schedule.
- Available time zones and daylight saving rules depend on the device's `Intl` data. Search covers time zone names rather than every city. Choose a city that follows the same zone rules if your town is missing.
- The planner uses 15-minute start increments and dates from 2000 through 2099. A meeting can finish the next day. The timeline shows the selected date, and the summary includes any rollover.
- Hours repeat every day, including weekends. The app does not check holidays, personal calendars or room availability. Calendar export does not send invitations.

## Panduan singkat

Pilih tanggal dan durasi rapat. Kota pertama menjadi acuan waktu. Gunakan **Add city** untuk menambah zona waktu dan tombol tiga titik untuk mengatur jam kerja. Pilih salah satu usulan waktu, lalu gunakan **Copy summary** untuk menyalin jadwal atau **Save .ics** untuk menyimpan acara ke kalender.

## Author and license

Created by [AhhcilShh](https://github.com/AhhcilShh). Distributed under the [MIT License](LICENSE).

## More from [AhhcilShh](https://github.com/AhhcilShh)

[Snippet Studio](https://github.com/AhhcilShh/snippet-studio) · [Chroma Deck](https://github.com/AhhcilShh/chroma-deck) · [Athena Workbench](https://github.com/AhhcilShh/athena-workbench)
