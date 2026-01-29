/*
  # Add Sort Order to Items

  ## Overview
  Adds a sort_order column to the items table to allow administrators to control
  the display order of items within their categories on the POS screen.

  ## Changes

  ### Items Table
  - Add `sort_order` column (integer, default 0)
  - This allows custom ordering of items within each category
  
  ## Purpose
  Allows admins to position items strategically on the POS screen for improved efficiency,
  placing frequently purchased items in convenient locations.
*/

ALTER TABLE items ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0;

COMMENT ON COLUMN items.sort_order IS 'Display order of items within their category. Lower numbers appear first.';
