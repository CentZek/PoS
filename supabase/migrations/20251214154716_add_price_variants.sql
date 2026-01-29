/*
  # Add Price Variants Support
  
  1. Changes
    - Add `variant_label` column to location_items (e.g., "Small", "Medium", "Large")
    - Add `variant_order` column to location_items for sorting
    - Allow multiple location_items entries for same location_id and item_id combination
    - Add category_id to sale_items for filtering
    
  2. Security
    - Maintain existing RLS policies
*/

-- Drop the unique constraint to allow multiple price variants per item per location
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'location_items_location_id_item_id_key'
  ) THEN
    ALTER TABLE location_items DROP CONSTRAINT location_items_location_id_item_id_key;
  END IF;
END $$;

-- Add variant columns to location_items
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'location_items' AND column_name = 'variant_label'
  ) THEN
    ALTER TABLE location_items ADD COLUMN variant_label text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'location_items' AND column_name = 'variant_order'
  ) THEN
    ALTER TABLE location_items ADD COLUMN variant_order integer DEFAULT 0;
  END IF;
END $$;

-- Add category_id to sale_items for filtering
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'sale_items' AND column_name = 'category_id'
  ) THEN
    ALTER TABLE sale_items ADD COLUMN category_id uuid REFERENCES categories(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Create new unique constraint that includes variant_label
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'location_items_location_item_variant_unique'
  ) THEN
    ALTER TABLE location_items 
    ADD CONSTRAINT location_items_location_item_variant_unique 
    UNIQUE(location_id, item_id, variant_label);
  END IF;
END $$;

-- Update existing location_items to have empty variant_label if null
UPDATE location_items SET variant_label = '' WHERE variant_label IS NULL;

-- Create index for better performance on category filtering
CREATE INDEX IF NOT EXISTS idx_sale_items_category_id ON sale_items(category_id);