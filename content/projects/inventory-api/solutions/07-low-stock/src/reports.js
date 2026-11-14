import { Router } from 'express';
import { validationFailed } from './errors.js';
import { findLocation } from './catalog.js';

/**
 * Products at or below their reorder point. :location is a location id, or null for every location.
 * The correlated subquery looks up one product's movements at a time; with the index on
 * stock_movements (product_id, location_id, qty) that is an index search, not a scan of the ledger.
 */
export const LOW_STOCK_SQL = `
  SELECT sku, name, reorder_point, on_hand FROM (
    SELECT p.sku, p.name, p.reorder_point,
      COALESCE((SELECT SUM(m.qty) FROM stock_movements m
                WHERE m.product_id = p.id AND (:location IS NULL OR m.location_id = :location)), 0) AS on_hand
    FROM products p
    WHERE p.reorder_point > 0
  )
  WHERE on_hand <= reorder_point
  ORDER BY reorder_point - on_hand DESC, sku`;

export function lowStock(db, { locationId = null } = {}) {
  return db.prepare(LOW_STOCK_SQL).all({ location: locationId }).map((row) => ({
    sku: row.sku, name: row.name, onHand: row.on_hand, reorderPoint: row.reorder_point, shortfall: row.reorder_point - row.on_hand,
  }));
}

export function reportsRouter({ db }) {
  const router = Router();
  router.get('/reports/low-stock', (req, res) => {
    let locationId = null;
    if (req.query.location !== undefined) {
      const location = typeof req.query.location === 'string' ? findLocation(db, req.query.location) : null;
      if (!location) throw validationFailed([{ field: 'location', message: `There is no location with code ${String(req.query.location)}.` }]);
      locationId = location.id;
    }
    res.json({ items: lowStock(db, { locationId }) });
  });
  return router;
}
