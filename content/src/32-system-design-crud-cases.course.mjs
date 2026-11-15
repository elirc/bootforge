import ecommerce from './32-system-design-crud-cases/ecommerce-orders.mjs';
import booking from './32-system-design-crud-cases/booking-reservations.mjs';
import tracker from './32-system-design-crud-cases/saas-project-tracker.mjs';
import reporting from './32-system-design-crud-cases/admin-reporting.mjs';
import collab from './32-system-design-crud-cases/collaborative-editing.mjs';
import api from './32-system-design-crud-cases/api-platform.mjs';
import practiceLab from './32-system-design-crud-cases/practice-lab.mjs';

export default {
  id: 'system-design-crud-cases',
  order: 32,
  strict: true,
  title: 'CRUD System Design Case Studies',
  description:
    'Six realistic CRUD products built incrementally: e-commerce inventory and orders, bookings and reservations, a multi-tenant project tracker, an admin dashboard with reporting, collaborative record editing, and a webhooks and public API platform. Each module starts from requirements and estimates, builds the core pieces in real in-memory SQLite (or deterministic plain-JS simulations), integrates them in a challenge, and ends with a written design review.',
  modules: [ecommerce, booking, tracker, reporting, collab, api, practiceLab],
};
