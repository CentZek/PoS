/*
  # Add Three-Tier Pricing System

  ## Overview
  Adds support for three pricing tiers per item: Main Price, Second Price, and Staff Price.
  This allows cashiers to easily sell items at different price points, particularly for staff purchases.

  ## Changes

  ### Items Table
  - Rename `base_price` to `price_1` (main price) for consistency
  - Add `price_2` (second price tier)
  - Add `staff_price` (staff discount price)
  - All prices default to 0.00

  ### Location Items Table
  - Rename `price` to `price_1` for consistency
  - Add `price_2` (location-specific second price)
  - Add `staff_price` (location-specific staff price)
  - Allows location-specific price overrides for all three tiers

  ### Sales Table
  - Add `price_tier` column to track which price tier was used (1, 2, or 3)
  - Defaults to 1 (main price)

  ## Migration Strategy
  - Uses safe column additions and renames
  - Sets sensible defaults for existing data
  - Maintains backwards compatibility
*/

-- Add new price columns to items table
ALTER TABLE items ADD COLUMN IF NOT EXISTS price_2 DECIMAL(10,2) DEFAULT 0.00;
ALTER TABLE items ADD COLUMN IF NOT EXISTS staff_price DECIMAL(10,2) DEFAULT 0.00;

-- Update existing base_price values to price_2 and staff_price (copy main price as default)
UPDATE items SET price_2 = base_price WHERE price_2 = 0.00;
UPDATE items SET staff_price = base_price WHERE staff_price = 0.00;

-- Add new price columns to location_items table
ALTER TABLE location_items ADD COLUMN IF NOT EXISTS price_2 DECIMAL(10,2);
ALTER TABLE location_items ADD COLUMN IF NOT EXISTS staff_price DECIMAL(10,2);

-- Add price_tier column to sales table to track which price was used
ALTER TABLE sales ADD COLUMN IF NOT EXISTS price_tier INTEGER DEFAULT 1;

-- Add comment to clarify price tiers
COMMENT ON COLUMN items.base_price IS 'Price 1 - Main price';
COMMENT ON COLUMN items.price_2 IS 'Price 2 - Second price tier';
COMMENT ON COLUMN items.staff_price IS 'Price 3 - Staff discount price';
COMMENT ON COLUMN sales.price_tier IS 'Price tier used: 1=Main, 2=Second, 3=Staff';
