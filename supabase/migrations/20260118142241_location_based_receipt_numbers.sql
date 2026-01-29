/*
  # Location-Based Receipt Numbering System
  
  ## Overview
  Changes receipt numbering from sequential (R000001) to location-based (K1001, K2002, etc.)
  Each location gets its own number sequence for easy filtering and identification.
  
  ## Changes Made
  
  ### 1. Receipt Number Sequences
  - Create separate sequence for each location (K1-K7)
  - Each sequence starts at 1
  - Format: {LOCATION}{4-digit-number} (e.g., K1001, K30015)
  
  ### 2. Updated Functions
  - Replace `generate_receipt_number()` to accept location parameter
  - Uses location-specific sequence for thread-safe generation
  - Advisory locks still prevent race conditions
  
  ### 3. Location Support
  - Supports locations K1 through K7
  - Easy to extend for additional locations
  - Backward compatible with existing receipts
  
  ## Examples
  - Location K1: K10001, K10002, K10003...
  - Location K3: K30001, K30002, K30003...
  - Location K7: K70001, K70002, K70003...
  
  ## Security
  - Maintains all existing RLS policies
  - Thread-safe with advisory locks
  - No changes to permissions
*/

-- ============================================================================
-- 1. CREATE LOCATION-SPECIFIC SEQUENCES
-- ============================================================================

-- Create sequences for each location (K1 through K7)
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k1 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k2 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k3 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k4 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k5 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k6 START 1;
CREATE SEQUENCE IF NOT EXISTS receipt_seq_k7 START 1;

-- Set sequences to start from current max + 1 for each location
DO $$
DECLARE
  loc TEXT;
  max_num INTEGER;
  seq_name TEXT;
BEGIN
  FOR loc IN SELECT unnest(ARRAY['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'])
  LOOP
    -- Get max number for this location
    EXECUTE format(
      'SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_number FROM %L) AS INTEGER)), 0) FROM receipts WHERE receipt_number LIKE %L',
      length(loc) + 1,
      loc || '%'
    ) INTO max_num;
    
    -- Set sequence value
    seq_name := 'receipt_seq_' || lower(loc);
    PERFORM setval(seq_name, GREATEST(max_num + 1, 1), false);
    
    RAISE NOTICE 'Set % to start at %', seq_name, GREATEST(max_num + 1, 1);
  END LOOP;
END $$;

-- ============================================================================
-- 2. UPDATE RECEIPT NUMBER GENERATION FUNCTION
-- ============================================================================

-- Replace function to accept location parameter
CREATE OR REPLACE FUNCTION generate_receipt_number(p_location TEXT)
RETURNS TEXT AS $$
DECLARE
  next_num INTEGER;
  receipt_num TEXT;
  seq_name TEXT;
  lock_key INTEGER;
BEGIN
  -- Validate location
  IF p_location NOT IN ('K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7') THEN
    RAISE EXCEPTION 'Invalid location: %. Must be K1-K7', p_location;
  END IF;
  
  -- Create unique lock key based on location
  lock_key := 123456 + (ascii(substring(p_location from 2))::integer);
  
  -- Acquire advisory lock for this location
  PERFORM pg_advisory_xact_lock(lock_key);
  
  -- Get sequence name for location
  seq_name := 'receipt_seq_' || lower(p_location);
  
  -- Get next value from location-specific sequence
  EXECUTE format('SELECT nextval(%L)', seq_name) INTO next_num;
  
  -- Format as K10001, K20001, etc. (location + 4 digits)
  receipt_num := p_location || LPAD(next_num::text, 4, '0');
  
  RETURN receipt_num;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 3. ADD HELPER FUNCTION FOR LOCATION STATISTICS
-- ============================================================================

-- Function to get receipt statistics by location
CREATE OR REPLACE FUNCTION get_location_receipt_stats()
RETURNS TABLE(
  location TEXT,
  total_receipts BIGINT,
  last_receipt_number TEXT,
  next_number INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH location_data AS (
    SELECT 
      r.location,
      COUNT(*)::BIGINT as total,
      MAX(r.receipt_number) as last_num
    FROM receipts r
    WHERE r.location IN ('K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7')
    GROUP BY r.location
  )
  SELECT 
    l.location,
    COALESCE(ld.total, 0),
    ld.last_num,
    CASE l.location
      WHEN 'K1' THEN (SELECT last_value FROM receipt_seq_k1)
      WHEN 'K2' THEN (SELECT last_value FROM receipt_seq_k2)
      WHEN 'K3' THEN (SELECT last_value FROM receipt_seq_k3)
      WHEN 'K4' THEN (SELECT last_value FROM receipt_seq_k4)
      WHEN 'K5' THEN (SELECT last_value FROM receipt_seq_k5)
      WHEN 'K6' THEN (SELECT last_value FROM receipt_seq_k6)
      WHEN 'K7' THEN (SELECT last_value FROM receipt_seq_k7)
    END::INTEGER + 1 as next_num
  FROM (SELECT unnest(ARRAY['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'])::TEXT as location) l
  LEFT JOIN location_data ld ON l.location = ld.location
  ORDER BY l.location;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. UPDATE ARCHIVED RECEIPTS (for consistency)
-- ============================================================================

-- No structural changes needed, but document that archived receipts
-- will maintain their original numbering format for historical accuracy
COMMENT ON TABLE archived_receipts IS 'Historical receipts maintaining original number format. New receipts use location-based numbering (K1-K7).';
