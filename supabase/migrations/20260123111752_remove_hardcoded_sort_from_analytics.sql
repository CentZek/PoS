/*
  # Remove Hardcoded Sort from Analytics Function
  
  ## Overview
  Removes the hardcoded ORDER BY clause from the analytics function so that
  the frontend can properly control sorting by quantity or revenue.
  
  ## Changes
  - Recreates `get_product_sales_analytics` function without ORDER BY clause
  - Frontend will handle all sorting logic
  - Returns results in natural database order (grouped only)
*/

DROP FUNCTION IF EXISTS get_product_sales_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, INTEGER, INTEGER);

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
    si.item_id,
    si.item_name,
    si.category_id,
    SUM(si.quantity)::BIGINT as total_quantity,
    SUM(si.subtotal)::NUMERIC as total_revenue,
    COUNT(DISTINCT si.sale_id)::BIGINT as transaction_count,
    AVG(si.unit_price)::NUMERIC as avg_unit_price
  FROM sale_items si
  INNER JOIN sales s ON si.sale_id = s.id
  WHERE 
    (p_location_id IS NULL OR s.location_id = p_location_id)
    AND (p_start_date IS NULL OR s.sale_date >= p_start_date)
    AND (p_end_date IS NULL OR s.sale_date <= p_end_date)
    AND (p_item_id IS NULL OR si.item_id = p_item_id)
    AND (p_category_id IS NULL OR si.category_id = p_category_id)
    AND (p_start_hour IS NULL OR EXTRACT(HOUR FROM s.sale_date) >= p_start_hour)
    AND (p_end_hour IS NULL OR EXTRACT(HOUR FROM s.sale_date) <= p_end_hour)
    AND s.status = 'completed'
  GROUP BY si.item_id, si.item_name, si.category_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_product_sales_analytics TO authenticated;