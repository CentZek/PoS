/*
  # Fix Category Toggle Trigger Constraint Mismatch

  1. Problem
    - The trigger function `sync_location_items_on_category_enable()` uses ON CONFLICT (location_id, item_id)
    - But the actual constraint on location_items is UNIQUE (location_id, item_id, variant_label)
    - This causes error: "there is no unique or exclusion constraint matching the ON CONFLICT specification"

  2. Solution
    - Update the trigger to use the correct three-column constraint
    - Add variant_label (empty string by default) to the ON CONFLICT clause

  3. Impact
    - Fixes category toggle operation in Assignments tab
    - Allows categories to be enabled/disabled without errors
*/

-- Update the trigger function to use the correct constraint
CREATE OR REPLACE FUNCTION sync_location_items_on_category_enable()
RETURNS TRIGGER AS $$
BEGIN
  -- Only proceed if category is being enabled
  IF NEW.is_enabled = true THEN
    -- Insert all items from this category into location_items
    INSERT INTO location_items (location_id, item_id, price, price_2, staff_price, is_available, variant_label)
    SELECT 
      NEW.location_id,
      i.id,
      i.base_price,
      i.price_2,
      i.staff_price,
      true,
      ''
    FROM items i
    WHERE i.category_id = NEW.category_id
    ON CONFLICT (location_id, item_id, variant_label) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
