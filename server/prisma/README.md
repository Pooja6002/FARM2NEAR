# FARM2NEAR Prisma Schema Notes

> **Status (Phase 0):** `schema.prisma` contains the complete approved **33-model** schema (17 core + 16 supporting). **No migration has been executed yet.** Migrations run in Phase 1 once `farm2near_dev` / `farm2near_test` credentials are configured in `server/.env`.

## Phase 1 Raw SQL Additions (append to initial migration)

```sql
-- Fuzzy multilingual search (EN / TA / HI)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_product_search_trgm
  ON "Product"
  USING gin ((coalesce("name", '') || ' ' || coalesce("nameTa", '') || ' ' || coalesce("nameHi", '')) gin_trgm_ops);

-- Partial unique indexes
CREATE UNIQUE INDEX IF NOT EXISTS uniq_default_address
  ON "Address"("userId")
  WHERE "isDefault" = true AND "deletedAt" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_primary_product_image
  ON "ProductImage"("productId")
  WHERE "isPrimary" = true;

-- NULL-safe Review uniqueness
CREATE UNIQUE INDEX IF NOT EXISTS uniq_product_review_per_order
  ON "Review"("orderId", "productId", "reviewerId")
  WHERE "productId" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_farmer_review_per_order
  ON "Review"("orderId", "reviewerId")
  WHERE "productId" IS NULL;

-- CHECK constraints
ALTER TABLE "Inventory"
  ADD CONSTRAINT chk_inventory_non_negative
  CHECK ("availableQty" >= 0 AND "reservedQty" >= 0 AND "lowStockThreshold" >= 0);

ALTER TABLE "Product"
  ADD CONSTRAINT chk_product_prices_qty
  CHECK (
    ("retailPrice" IS NULL OR "retailPrice" > 0) AND
    ("wholesalePrice" IS NULL OR "wholesalePrice" > 0) AND
    "minOrderQty" > 0 AND
    ("maxOrderQty" IS NULL OR "maxOrderQty" >= "minOrderQty")
  );

ALTER TABLE "Order"
  ADD CONSTRAINT chk_order_amounts
  CHECK (
    "subtotal" >= 0 AND
    "deliveryFee" >= 0 AND
    "discountAmount" >= 0 AND
    "totalAmount" >= 0 AND
    "refundedAmount" >= 0 AND
    "refundedAmount" <= "totalAmount"
  );

ALTER TABLE "OrderItem"
  ADD CONSTRAINT chk_order_item_qty_price
  CHECK (
    "orderedQty" > 0 AND
    "fulfilledQty" >= 0 AND "fulfilledQty" <= "orderedQty" AND
    "refundedQty" >= 0 AND "refundedQty" <= "orderedQty" AND
    "unitPrice" > 0
  );

ALTER TABLE "Payment"
  ADD CONSTRAINT chk_payment_amounts
  CHECK ("amount" > 0 AND "refundedAmount" >= 0 AND "refundedAmount" <= "amount");

ALTER TABLE "Refund"
  ADD CONSTRAINT chk_refund_amount
  CHECK ("amount" > 0);

ALTER TABLE "Review"
  ADD CONSTRAINT chk_review_rating
  CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "Address"
  ADD CONSTRAINT chk_address_coords
  CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);

ALTER TABLE "FarmerProfile"
  ADD CONSTRAINT chk_farmer_coords_radius
  CHECK ("farmLat" BETWEEN -90 AND 90 AND "farmLng" BETWEEN -180 AND 180 AND "deliveryRadiusKm" BETWEEN 1 AND 200);

ALTER TABLE "Negotiation"
  ADD CONSTRAINT chk_negotiation_positive
  CHECK ("requestedQty" > 0 AND "proposedUnitPrice" > 0 AND ("agreedUnitPrice" IS NULL OR "agreedUnitPrice" > 0));
```
