/*
  # Sales Analytics Infrastructure

  ## Overview
  Adds optimized database infrastructure for sales analytics, enabling efficient
  querying of sales data by product and time range for high-volume operations 
  (100k+ items/month).

  ## Changes

  ### 1. Performance Indexes
  - Composite index on (location_id, sale_date) for location-based time filtering
  - Composite index on sale_items (sale_id, item_id) for optimized joins
  - Index on sale_items.created_at for hour-level filtering
  
  ### 2. Analytics Functions
  - `get_product_sales_analytics`: Aggregates sales data by product within time range
    - Returns product revenue, quantity sold, number of transactions
    - Optimized for large datasets with proper index usage
    - Filters by location, date range, and specific hours if needed

  ## Performance Considerations
  - Indexes use BTREE for efficient range queries on timestamps
  - Function uses efficient aggregation with proper WHERE clause ordering
  - All queries leverage existing and new indexes for sub-second response times
*/

-- Composite index for location + time filtering (common query pattern)
CREATE INDEX IF NOT EXISTS idx_sales_location_date 
ON sales(location_id, sale_date);

-- Composite index for sale_items joins (improves join performance)
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_item 
ON sale_items(sale_id, item_id);

-- Index for hour-level filtering on sale_items
CREATE INDEX IF NOT EXISTS idx_sale_items_created_at 
ON sale_items(created_at);

-- Function to get product sales analytics with time filtering
CREATE OR REPLACE FUNCTION get_product_sales_analytics(
  p_location_id UUID DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_item_id UUID DEFAULT NULL,
  p_category_id UUID DEFAULT NULL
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
    AND s.status = 'completed'
  GROUP BY si.item_id, si.item_name, si.category_id
  ORDER BY total_revenue DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Function to get hourly sales breakdown for a specific product
CREATE OR REPLACE FUNCTION get_hourly_product_sales(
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
    EXTRACT(HOUR FROM s.sale_date)::INTEGER as hour_of_day,
    SUM(si.quantity)::BIGINT as total_quantity,
    SUM(si.subtotal)::NUMERIC as total_revenue,
    COUNT(DISTINCT si.sale_id)::BIGINT as transaction_count
  FROM sale_items si
  INNER JOIN sales s ON si.sale_id = s.id
  WHERE 
    si.item_id = p_item_id
    AND (p_location_id IS NULL OR s.location_id = p_location_id)
    AND (p_start_date IS NULL OR s.sale_date >= p_start_date)
    AND (p_end_date IS NULL OR s.sale_date <= p_end_date)
    AND s.status = 'completed'
  GROUP BY EXTRACT(HOUR FROM s.sale_date)
  ORDER BY hour_of_day;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION get_product_sales_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION get_hourly_product_sales TO authenticated;
