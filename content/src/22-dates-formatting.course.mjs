import timestamps from './22-dates-formatting/timestamps.mjs';
import formatting from './22-dates-formatting/formatting.mjs';
import calendar from './22-dates-formatting/calendar.mjs';
import practiceLab from './22-dates-formatting/practice-lab.mjs';

// Wave 15 rewrite (c13b, B-08): zone-aware dates with Intl and an explicit timeZone in every call. Every item injects
// its instants, so the course grades the same under any machine TZ.
export default {
  id: 'dates-formatting',
  order: 22,
  track: 'backend',
  title: 'Dates, Time Zones & Formatting',
  description:
    'The date bugs CRUD apps actually ship, and how to avoid them: store instants in UTC, show them in the user\'s zone with Intl and an explicit timeZone, compute the user\'s "today" from a stored IANA zone, keep date-only fields as dates, use half-open ranges, schedule recurring events that survive DST, and a preview of Temporal.',
  modules: [timestamps, formatting, calendar, practiceLab],
};
