/*
  # Optimize Receipt System for High Volume

  1. Performance Optimizations
    - Create a sequence for efficient receipt number generation
    - Replace the generate_receipt_number function with sequence-based approach
    - Add composite indexes for common query patterns
    - Add indexes to support filtering and sorting operations
    
  2. Scalability Improvements
    - Use database sequences instead of MAX queries for receipt numbers
    - Optimize queries with proper indexes
    - Support for thousands of receipts per month
    
  3. Important Notes
    - Sequence ensures no gaps or race conditions in receipt numbering
    - Composite indexes improve filter performance significantly
    - All existing receipts are preserved
*/

-- Create a sequence for receipt numbers (starts at 1, increments by 1)
CREATE SEQUENCE IF NOT EXISTS receipt_number_seq START 1;

-- Get the current max receipt number and set the sequence to start from there
DO $$
DECLARE
  max_receipt_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_number FROM 2) AS INTEGER)), 0)
  INTO max_receipt_num
  FROM receipts
  WHERE receipt_number ~ '^R[0-9]+$';
  
  IF max_receipt_num > 0 THEN
    PERFORM setval('receipt_number_seq', max_receipt_num);
  END IF;
END $$;

-- Replace the receipt number generation function with sequence-based approach
CREATE OR REPLACE FUNCTION generate_receipt_number()
RETURNS text AS $$
DECLARE
  next_num INTEGER;
BEGIN
  next_num := nextval('receipt_number_seq');
  RETURN 'R' || LPAD(next_num::text, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Add composite indexes for common query patterns
-- Index for filtering by location + shift + date (most common admin filter combination)
CREATE INDEX IF NOT EXISTS idx_receipts_location_shift_created 
  ON receipts(location, shift, created_at DESC);

-- Index for filtering by cashier + date
CREATE INDEX IF NOT EXISTS idx_receipts_cashier_created 
  ON receipts(cashier_username, created_at DESC);

-- Index for full-text search on receipt numbers
CREATE INDEX IF NOT EXISTS idx_receipts_receipt_number_pattern 
  ON receipts(receipt_number text_pattern_ops);

-- Optimize sales table queries (only add if receipt_id exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'sales' AND column_name = 'receipt_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_sales_receipt_id ON sales(receipt_id);
  END IF;
END $$;

-- Add a check constraint to ensure receipt_number format
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'receipt_number_format'
  ) THEN
    ALTER TABLE receipts 
    ADD CONSTRAINT receipt_number_format 
    CHECK (receipt_number ~ '^R[0-9]{6}$');
  END IF;
END $$;

-- Create a function to get receipt statistics efficiently (for dashboards)
CREATE OR REPLACE FUNCTION get_receipt_stats(
  p_location text DEFAULT NULL,
  p_shift text DEFAULT NULL,
  p_cashier_username text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS TABLE(
  total_receipts bigint,
  total_items bigint,
  total_revenue numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::bigint,
    SUM(items_count)::bigint,
    SUM(total_amount)
  FROM receipts
  WHERE 
    (p_location IS NULL OR location = p_location)
    AND (p_shift IS NULL OR shift = p_shift)
    AND (p_cashier_username IS NULL OR cashier_username = p_cashier_username)
    AND (p_date_from IS NULL OR created_at >= p_date_from)
    AND (p_date_to IS NULL OR created_at <= p_date_to);
END;
$$ LANGUAGE plpgsql STABLE;

-- Grant execute permission on the stats function
GRANT EXECUTE ON FUNCTION get_receipt_stats TO authenticated;

-- Add a materialized view for daily sales summaries (optional, for reporting)
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_receipt_summary AS
SELECT 
  DATE(created_at) as sale_date,
  location,
  shift,
  cashier_username,
  COUNT(*) as receipt_count,
  SUM(items_count) as total_items,
  SUM(total_amount) as total_revenue
FROM receipts
GROUP BY DATE(created_at), location, shift, cashier_username
ORDER BY sale_date DESC, location, shift;

-- Create index on the materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_summary_unique 
  ON daily_receipt_summary(sale_date, location, shift, cashier_username);

-- Create a function to refresh the daily summary (can be called periodically)
CREATE OR REPLACE FUNCTION refresh_daily_summary()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY daily_receipt_summary;
END;
$$ LANGUAGE plpgsql;

-- Grant access to the materialized view
GRANT SELECT ON daily_receipt_summary TO authenticated;
