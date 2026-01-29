/*
  # Performance Monitoring and Additional Indexes

  ## Overview
  Adds performance monitoring capabilities and additional indexes
  for handling millions of sales records efficiently.

  ## Changes

  ### 1. Additional Indexes
  - Composite index on (status, sale_date) for completed sales queries
  - Index on sales.payment_method for payment analysis
  - Composite index for category + item analytics

  ### 2. Performance Monitoring Function
  - get_table_sizes: Returns disk space usage for all tables
  - check_table_health: Identifies potential issues
  - vacuum_analyze_all: Maintenance function to optimize statistics

  ### 3. Data Health Monitoring
  - Automatically identifies old data that should be archived
  - Provides warnings when active table grows too large
  - Alerts on unsynced sales

  ## Performance Impact
  - Status-based queries optimized for common patterns
  - Better query planning with updated statistics
  - Proactive monitoring prevents performance degradation
*/

-- ============================================================================
-- 1. ADDITIONAL PERFORMANCE INDEXES
-- ============================================================================

-- Composite index for completed sales by date (common pattern)
CREATE INDEX IF NOT EXISTS idx_sales_status_date 
ON sales (status, sale_date DESC) 
WHERE status = 'completed';

-- Index payment method on sales for payment analysis
CREATE INDEX IF NOT EXISTS idx_sales_payment_method 
ON sales (payment_method);

-- Composite index for category + item analytics
CREATE INDEX IF NOT EXISTS idx_sale_items_category_item 
ON sale_items (category_id, item_id);

-- ============================================================================
-- 2. PERFORMANCE MONITORING FUNCTIONS
-- ============================================================================

-- Function to get table sizes (identify growth patterns)
CREATE OR REPLACE FUNCTION get_table_sizes()
RETURNS TABLE(
  table_name TEXT,
  row_count BIGINT,
  total_size TEXT,
  table_size TEXT,
  indexes_size TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    relname::TEXT,
    n_tup_ins - n_tup_del AS row_count,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
    pg_size_pretty(pg_relation_size(relid)) AS table_size,
    pg_size_pretty(pg_total_relation_size(relid) - pg_relation_size(relid)) AS indexes_size
  FROM pg_stat_user_tables
  WHERE schemaname = 'public'
    AND relname IN ('sales', 'sale_items', 'receipts', 'items', 'locations', 'categories')
  ORDER BY pg_total_relation_size(relid) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if tables need maintenance
CREATE OR REPLACE FUNCTION check_table_health()
RETURNS TABLE(
  table_name TEXT,
  status TEXT,
  message TEXT,
  recommendation TEXT
) AS $$
BEGIN
  RETURN QUERY
  
  -- Check receipts table size
  SELECT 
    'receipts'::TEXT,
    CASE 
      WHEN COUNT(*) > 1000000 THEN 'WARNING'
      WHEN COUNT(*) > 500000 THEN 'INFO'
      ELSE 'OK'
    END,
    'Total receipts: ' || COUNT(*)::TEXT,
    CASE 
      WHEN COUNT(*) > 1000000 THEN 'Consider archiving receipts older than 90 days'
      WHEN COUNT(*) > 500000 THEN 'Monitor growth, archive if needed'
      ELSE 'Table size is healthy'
    END
  FROM receipts
  
  UNION ALL
  
  -- Check sales table size
  SELECT 
    'sales'::TEXT,
    CASE 
      WHEN COUNT(*) > 1000000 THEN 'WARNING'
      WHEN COUNT(*) > 500000 THEN 'INFO'
      ELSE 'OK'
    END,
    'Total sales: ' || COUNT(*)::TEXT,
    CASE 
      WHEN COUNT(*) > 1000000 THEN 'Consider implementing partitioning by date'
      WHEN COUNT(*) > 500000 THEN 'Monitor query performance'
      ELSE 'Table size is healthy'
    END
  FROM sales
  
  UNION ALL
  
  -- Check sale_items table size
  SELECT 
    'sale_items'::TEXT,
    CASE 
      WHEN COUNT(*) > 5000000 THEN 'WARNING'
      WHEN COUNT(*) > 2000000 THEN 'INFO'
      ELSE 'OK'
    END,
    'Total items: ' || COUNT(*)::TEXT,
    CASE 
      WHEN COUNT(*) > 5000000 THEN 'Large table, ensure indexes are optimal'
      WHEN COUNT(*) > 2000000 THEN 'Monitor query performance'
      ELSE 'Table size is healthy'
    END
  FROM sale_items
  
  UNION ALL
  
  -- Check for old unsynced sales
  SELECT 
    'sales (unsynced)'::TEXT,
    CASE 
      WHEN COUNT(*) > 100 THEN 'ERROR'
      WHEN COUNT(*) > 10 THEN 'WARNING'
      ELSE 'OK'
    END,
    'Unsynced sales: ' || COUNT(*)::TEXT,
    CASE 
      WHEN COUNT(*) > 100 THEN 'Critical: Check sync service and network'
      WHEN COUNT(*) > 10 THEN 'Some sales not synced, investigate'
      ELSE 'All sales properly synced'
    END
  FROM sales
  WHERE synced = false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update table statistics (run during maintenance windows)
CREATE OR REPLACE FUNCTION vacuum_analyze_all()
RETURNS TEXT AS $$
BEGIN
  VACUUM ANALYZE sales;
  VACUUM ANALYZE sale_items;
  VACUUM ANALYZE receipts;
  VACUUM ANALYZE items;
  VACUUM ANALYZE location_items;
  VACUUM ANALYZE categories;
  
  RETURN 'Vacuum and analyze completed successfully';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 3. GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION get_table_sizes TO authenticated;
GRANT EXECUTE ON FUNCTION check_table_health TO authenticated;
GRANT EXECUTE ON FUNCTION vacuum_analyze_all TO authenticated;

-- ============================================================================
-- 4. RUN INITIAL ANALYSIS
-- ============================================================================

-- Update statistics for all tables
ANALYZE sales;
ANALYZE sale_items;
ANALYZE receipts;
ANALYZE items;
ANALYZE location_items;
ANALYZE categories;
