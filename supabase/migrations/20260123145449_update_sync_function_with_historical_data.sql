/*
  # Update sync_pending_sale Function to Include Historical Data

  ## Overview
  Updates the `sync_pending_sale` function to capture category_name and variant_label
  at time of sale. This ensures that if items or categories are renamed or deleted,
  historical sales data remains accurate.

  ## Changes Made
  - Add `category_name` parameter to receipt_items insert
  - Add `variant_label` parameter to receipt_items insert
  - These fields preserve the names at time of transaction

  ## Why This Matters
  In a POS system, master data (items/categories) can be renamed or soft-deleted.
  Without capturing these values at time of sale, historical reports would show
  incorrect or missing information.

  ## Security
  - Function remains SECURITY DEFINER
  - No changes to RLS policies needed
  - Data integrity maintained
*/

CREATE OR REPLACE FUNCTION sync_pending_sale(
  -- Receipt/Sale combined data
  p_cashier_id UUID,
  p_cashier_username TEXT,
  p_shift TEXT,
  p_location TEXT,
  p_payment_method TEXT,
  p_sale_date TIMESTAMPTZ,
  p_location_id UUID,
  p_sale_number TEXT,
  p_subtotal NUMERIC,
  p_tax NUMERIC,
  p_total NUMERIC,
  -- Sale items data (as JSON)
  p_sale_items JSONB,
  -- Optional parameters
  p_price_tier INTEGER DEFAULT 1
)
RETURNS TEXT AS $$
DECLARE
  v_receipt_id UUID;
  v_receipt_number TEXT;
  v_items_count INTEGER;
  v_item JSONB;
BEGIN
  -- Validate input
  IF p_cashier_id IS NULL OR p_location_id IS NULL THEN
    RAISE EXCEPTION 'Cashier ID and Location ID are required';
  END IF;

  IF p_sale_items IS NULL OR jsonb_array_length(p_sale_items) = 0 THEN
    RAISE EXCEPTION 'Sale must contain at least one item';
  END IF;

  -- Count items for receipt
  SELECT SUM((item->>'quantity')::INTEGER)
  INTO v_items_count
  FROM jsonb_array_elements(p_sale_items) AS item;

  -- Generate receipt number (location-based)
  SELECT generate_receipt_number(p_location) INTO v_receipt_number;

  -- Insert receipt with all data (no separate sales table insert needed)
  INSERT INTO receipts (
    receipt_number,
    cashier_id,
    cashier_username,
    shift,
    location,
    total_amount,
    items_count,
    payment_method,
    created_at,
    location_id,
    sale_number,
    subtotal,
    tax,
    status,
    synced,
    sale_date,
    price_tier
  ) VALUES (
    v_receipt_number,
    p_cashier_id,
    p_cashier_username,
    p_shift,
    p_location,
    p_total,
    v_items_count,
    p_payment_method,
    p_sale_date,
    p_location_id,
    p_sale_number,
    p_subtotal,
    p_tax,
    'completed',
    true,
    p_sale_date,
    COALESCE(p_price_tier, 1)
  )
  RETURNING id INTO v_receipt_id;

  -- Insert all receipt items with historical data capture
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_sale_items)
  LOOP
    INSERT INTO receipt_items (
      receipt_id,
      item_id,
      item_name,
      quantity,
      unit_price,
      subtotal,
      category_id,
      category_name,
      variant_label
    ) VALUES (
      v_receipt_id,
      (v_item->>'item_id')::UUID,
      v_item->>'item_name',
      (v_item->>'quantity')::INTEGER,
      (v_item->>'unit_price')::NUMERIC,
      (v_item->>'subtotal')::NUMERIC,
      (v_item->>'category_id')::UUID,
      COALESCE(v_item->>'category_name', ''),
      COALESCE(v_item->>'variant_label', '')
    );
  END LOOP;

  -- Return receipt number for confirmation
  RETURN v_receipt_number;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION sync_pending_sale TO authenticated;

-- Update comment
COMMENT ON FUNCTION sync_pending_sale IS 
'Atomically syncs a pending sale from offline storage. Creates receipt and receipt_items in single transaction. Captures category_name and variant_label for historical data integrity.';
