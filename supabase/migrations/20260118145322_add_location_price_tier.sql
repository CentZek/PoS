/*
  # Add Location-Based Default Price Tier

  ## Overview
  Adds a default price tier setting to each location. This allows administrators to configure
  which price tier (1 or 2) should be used by default at each location, while staff pricing
  remains accessible via a toggle button for all locations.

  ## Changes

  ### Locations Table
  - Add `default_price_tier` column (integer, default 1)
  - Valid values: 1 (main price) or 2 (secondary price)
  - Staff price (tier 3) remains available as a toggle at all locations

  ## Use Case
  - 6 locations use Price 1 by default
  - 1 location uses Price 2 by default (items cheaper at that location)
  - All locations can access Staff pricing via toggle button
*/

-- Add default_price_tier column to locations table
ALTER TABLE locations ADD COLUMN IF NOT EXISTS default_price_tier INTEGER DEFAULT 1;

-- Add constraint to ensure valid price tier values (1 or 2)
ALTER TABLE locations ADD CONSTRAINT valid_price_tier CHECK (default_price_tier IN (1, 2));

-- Add comment to clarify usage
COMMENT ON COLUMN locations.default_price_tier IS 'Default price tier for this location: 1 (main price) or 2 (secondary price). Staff price (tier 3) is always available via toggle.';
