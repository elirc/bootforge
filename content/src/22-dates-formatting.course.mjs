import timestamps from './22-dates-formatting/timestamps.mjs';
import utcMath from './22-dates-formatting/utc-math.mjs';
import durations from './22-dates-formatting/durations.mjs';
import formatting from './22-dates-formatting/formatting.mjs';
import calendar from './22-dates-formatting/calendar.mjs';
import practiceLab from './22-dates-formatting/practice-lab.mjs';
import timeZones from './22-dates-formatting/time-zones.mjs';

export default {
  id: 'dates-formatting',
  strict: true,
  order: 22,
  title: 'Dates, Time & Formatting',
  description:
    'Deterministic date and time engineering in UTC — epoch arithmetic, durations and humanization, strict parsing, hand-built formatting, and the calendar logic behind ranges, business days, and recurring events.',
  modules: [timestamps, utcMath, durations, formatting, calendar, timeZones, practiceLab],
};
