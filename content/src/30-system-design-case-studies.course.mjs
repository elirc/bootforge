import urlShortener from './30-system-design-case-studies/url-shortener.mjs';
import rateLimiter from './30-system-design-case-studies/rate-limiter.mjs';
import newsFeed from './30-system-design-case-studies/news-feed.mjs';
import chat from './30-system-design-case-studies/chat-notifications.mjs';
import fileStorage from './30-system-design-case-studies/file-storage.mjs';
import autocomplete from './30-system-design-case-studies/autocomplete.mjs';
import payments from './30-system-design-case-studies/payments-ledger.mjs';
import practiceLab from './30-system-design-case-studies/practice-lab.mjs';

export default {
  id: 'system-design-case-studies',
  strict: true,
  order: 30,
  title: 'System Design Case Studies',
  description:
    'Seven classic systems built incrementally: a URL shortener, a rate-limiter service, a news feed, chat and notifications, file uploads with storage metadata, search autocomplete, and a payments ledger. Each module estimates the load, builds the core components as deterministic in-memory simulations (or real in-memory SQLite), integrates them in a challenge, and ends with a written design review.',
  modules: [urlShortener, rateLimiter, newsFeed, chat, fileStorage, autocomplete, payments, practiceLab],
};
