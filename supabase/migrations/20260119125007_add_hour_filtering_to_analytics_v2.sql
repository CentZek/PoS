/*
  # Add Hour-Based Filtering to Analytics

  ## Overview
  Updates the sales analytics function to support filtering by time of day (hours).
  This allows querying sales data between specific hours, e.g., "show me sales between 8 AM and 5 PM".

  ## Changes
  
  ### 1. Updated Function
  - Drops the old `get_product_sales_analytics` function with 5 parameters
  - Creates new version with 7 parameters (added p_start_hour and p_end_hour)
  - Filters sales by EXTRACT(HOUR FROM sale_date) within the specified hour range
  - Hour range is inclusive on both ends
  - When no hours specified, returns all hours (backward compatible)

  ### 2. Removed Function
  - Dropped `get_hourly_product_sales` as it's no longer needed
  
  ## Performance
  - Uses existing indexes on sale_date for efficient filtering
  - Hour extraction is performed after date filtering for optimal performance
*/

-- Drop the old hourly function
DROP FUNCTION IF EXISTS get_hourly_product_sales(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ);

-- Drop the old analytics function (with 5 parameters)
DROP FUNCTION IF EXISTS get_product_sales_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID);

-- Create new analytics function with hour filtering support
CREATE OR REPLACE FUNCTION get_product_sales_analytics(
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
    AND (p_start_hour IS NULL OR EXTRACT(HOUR FROM r.sale_date) >= p_start_hour)
    AND (p_end_hour IS NULL OR EXTRACT(HOUR FROM r.sale_date) <= p_end_hour)
    AND r.status = 'completed'
  GROUP BY ri.item_id, ri.item_name, ri.category_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Ensure permissions are set
GRANT EXECUTE ON FUNCTION get_product_sales_analytics TO authenticated;
