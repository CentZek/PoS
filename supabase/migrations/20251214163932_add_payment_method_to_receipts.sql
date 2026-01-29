/*
  # Add Payment Method to Receipts

  1. Schema Changes
    - Add payment_method column to receipts table
    - Add check constraint to ensure valid payment methods
    
  2. Important Notes
    - Default to 'cash' for backward compatibility
    - Only allows 'cash' or 'card' values
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'receipts' AND column_name = 'payment_method'
  ) THEN
    ALTER TABLE receipts ADD COLUMN payment_method text DEFAULT 'cash';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'receipts_payment_method_check'
  ) THEN
    ALTER TABLE receipts 
    ADD CONSTRAINT receipts_payment_method_check 
    CHECK (payment_method IN ('cash', 'card'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_receipts_payment_method 
  ON receipts(payment_method);

CREATE OR REPLACE FUNCTION get_daily_cashier_report(
  p_cashier_username text,
  p_location text,
  p_shift text,
  p_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE(
  payment_method text,
  receipt_count bigint,
  total_amount numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.payment_method,
    COUNT(*)::bigint as receipt_count,
    SUM(r.total_amount) as total_amount
  FROM receipts r
  WHERE 
    r.cashier_username = p_cashier_username
    AND r.location = p_location
    AND r.shift = p_shift
    AND DATE(r.created_at) = p_date
  GROUP BY r.payment_method
  ORDER BY r.payment_method;
END;
$$ LANGUAGE plpgsql STABLE;

GRANT EXECUTE ON FUNCTION get_daily_cashier_report TO authenticated;
