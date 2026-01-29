/*
  # Auto-sync items when category is enabled for location

  1. New Functions
    - `sync_location_items_on_category_enable()` - Automatically adds all items from a category to location_items when the category is enabled for a location
  
  2. Changes
    - Creates a trigger that runs after INSERT or UPDATE on location_categories
    - When a category is enabled (is_enabled = true), all items from that category are automatically added to location_items
    - Items are added with their default prices (base_price, price_2, staff_price)
    - Items are set as available by default
    - Prevents duplicate entries using ON CONFLICT DO NOTHING
  
  3. Behavior
    - When enabling a category: automatically adds all its items to the location
    - When disabling a category: does nothing (keeps items for historical data)
    - Idempotent: safe to enable/disable/enable again
*/

-- Function to sync items when a category is enabled
CREATE OR REPLACE FUNCTION sync_location_items_on_category_enable()
RETURNS TRIGGER AS $$
BEGIN
  -- Only proceed if category is being enabled
  IF NEW.is_enabled = true THEN
    -- Insert all items from this category into location_items
    INSERT INTO location_items (location_id, item_id, price, price_2, staff_price, is_available)
    SELECT 
      NEW.location_id,
      i.id,
      i.base_price,
      i.price_2,
      i.staff_price,
      true
    FROM items i
    WHERE i.category_id = NEW.category_id
    ON CONFLICT (location_id, item_id) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on location_categories
DROP TRIGGER IF EXISTS trigger_sync_items_on_category_enable ON location_categories;

CREATE TRIGGER trigger_sync_items_on_category_enable
  AFTER INSERT OR UPDATE OF is_enabled ON location_categories
  FOR EACH ROW
  EXECUTE FUNCTION sync_location_items_on_category_enable();
