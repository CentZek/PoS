/*
  # Update Analytics Functions for Unified Schema

  ## Overview
  Updates all analytics and reporting functions to query from the unified
  receipts and receipt_items tables instead of the old sales and sale_items tables.

  ## Changes
  - `get_product_sales_analytics`: Now queries receipt_items joined with receipts
  - `get_hourly_product_sales`: Now queries receipt_items joined with receipts  
  - `get_receipt_stats`: Already exists, no changes needed

  ## Performance
  - Queries are now simpler (no need to join receipts -> sales -> sale_items)
  - Direct path: receipts -> receipt_items
  - Maintains all existing indexes for optimal performance
*/

-- Drop existing functions with correct signatures
DROP FUNCTION IF EXISTS get_product_sales_analytics(uuid, timestamptz, timestamptz, uuid, uuid, integer, integer);
DROP FUNCTION IF EXISTS get_hourly_product_sales(uuid, uuid, timestamptz, timestamptz);

-- Recreate product sales analytics function with hour filtering
CREATE FUNCTION get_product_sales_analytics(
  p_location_id UUID DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_item_id UUID DEFAULT NULL,
  p_category_id UUID DEFAULT NULL,
  p_start_hour INTEGER DEFAULT NULL,
  p_end_hour INTEGER DEFAULT NULL
)
RETURNS TABLE(
  item_id UUID,
  item_name TEXT,
  category_id UUID,
  total_quantity BIGINT,
  total_revenue NUMERIC,
  transaction_count BIGINT,
  avg_unit_price NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ri.item_id,
    ri.item_name,
    ri.category_id,
    SUM(ri.quantity)::BIGINT as total_quantity,
    SUM(ri.subtotal)::NUMERIC as total_revenue,
    COUNT(DISTINCT ri.receipt_id)::BIGINT as transaction_count,
    AVG(ri.unit_price)::NUMERIC as avg_unit_price
  FROM receipt_items ri
  INNER JOIN receipts r ON ri.receipt_id = r.id
  WHERE 
    (p_location_id IS NULL OR r.location_id = p_location_id)
    AND (p_start_date IS NULL OR r.sale_date >= p_start_date)
    AND (p_end_date IS NULL OR r.sale_date <= p_end_date)
    AND (p_item_id IS NULL OR ri.item_id = p_item_id)
    AND (p_category_id IS NULL OR ri.category_id = p_category_id)
    AND (p_start_hour IS NULL OR EXTRACT(HOUR FROM r.sale_date)::INTEGER >= p_start_hour)
    AND (p_end_hour IS NULL OR EXTRACT(HOUR FROM r.sale_date)::INTEGER <= p_end_hour)
    AND r.status = 'completed'
  GROUP BY ri.item_id, ri.item_name, ri.category_id
  ORDER BY total_revenue DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Recreate hourly product sales function
CREATE FUNCTION get_hourly_product_sales(
  p_item_id UUID,
  p_location_id UUID DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE(
  hour_of_day INTEGER,
  total_quantity BIGINT,
  total_revenue NUMERIC,
  transaction_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    EXTRACT(HOUR FROM r.sale_date)::INTEGER as hour_of_day,
    SUM(ri.quantity)::BIGINT as total_quantity,
    SUM(ri.subtotal)::NUMERIC as total_revenue,
    COUNT(DISTINCT ri.receipt_id)::BIGINT as transaction_count
  FROM receipt_items ri
  INNER JOIN receipts r ON ri.receipt_id = r.id
  WHERE 
    ri.item_id = p_item_id
    AND (p_location_id IS NULL OR r.location_id = p_location_id)
    AND (p_start_date IS NULL OR r.sale_date >= p_start_date)
    AND (p_end_date IS NULL OR r.sale_date <= p_end_date)
    AND r.status = 'completed'
  GROUP BY EXTRACT(HOUR FROM r.sale_date)
  ORDER BY hour_of_day;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_product_sales_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION get_hourly_product_sales TO authenticated;

-- Add helpful comments
COMMENT ON FUNCTION get_product_sales_analytics IS 'Get aggregated sales data by product with optional hour filtering. Now queries unified receipts table.';
COMMENT ON FUNCTION get_hourly_product_sales IS 'Get hourly sales breakdown for a specific product. Now queries unified receipts table.';
