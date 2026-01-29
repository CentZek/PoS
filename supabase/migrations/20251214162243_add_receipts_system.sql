/*
  # Add Receipts System

  1. New Tables
    - `receipts`
      - `id` (uuid, primary key)
      - `receipt_number` (text, unique) - Sequential receipt number
      - `cashier_id` (uuid) - Reference to user who created the receipt
      - `cashier_username` (text) - Denormalized cashier username for filtering
      - `shift` (text) - Extracted from cashier username (A/B/C)
      - `location` (text) - Extracted from cashier username (K1/K2/K3)
      - `total_amount` (numeric) - Total amount for the receipt
      - `items_count` (integer) - Number of items in the receipt
      - `created_at` (timestamptz)
  
  2. Changes to Existing Tables
    - Add `receipt_id` to sales table
    - Remove `created_by` from sales (use receipt's cashier_id instead)
  
  3. Security
    - Enable RLS on receipts table
    - Cashiers can create and read their own receipts
    - Admins can read and delete all receipts
    - When a receipt is deleted, cascade to sales
*/

-- Create receipts table
CREATE TABLE IF NOT EXISTS receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number text UNIQUE NOT NULL,
  cashier_id uuid REFERENCES auth.users(id) NOT NULL,
  cashier_username text NOT NULL,
  shift text NOT NULL,
  location text NOT NULL,
  total_amount numeric NOT NULL DEFAULT 0,
  items_count integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Add receipt_id to sales table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'sales' AND column_name = 'receipt_id'
  ) THEN
    ALTER TABLE sales ADD COLUMN receipt_id uuid REFERENCES receipts(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_receipts_cashier ON receipts(cashier_id);
CREATE INDEX IF NOT EXISTS idx_receipts_shift ON receipts(shift);
CREATE INDEX IF NOT EXISTS idx_receipts_location ON receipts(location);
CREATE INDEX IF NOT EXISTS idx_receipts_created_at ON receipts(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_receipt ON sales(receipt_id);

-- Enable RLS
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;

-- Cashiers can create their own receipts
CREATE POLICY "Cashiers can create own receipts"
  ON receipts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = cashier_id);

-- Users can read their own receipts
CREATE POLICY "Users can read own receipts"
  ON receipts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = cashier_id);

-- Admins can read all receipts
CREATE POLICY "Admins can read all receipts"
  ON receipts
  FOR SELECT
  TO authenticated
  USING (is_admin());

-- Admins can delete receipts
CREATE POLICY "Admins can delete receipts"
  ON receipts
  FOR DELETE
  TO authenticated
  USING (is_admin());

-- Function to generate next receipt number
CREATE OR REPLACE FUNCTION generate_receipt_number()
RETURNS text AS $$
DECLARE
  next_num integer;
  receipt_num text;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_number FROM 2) AS integer)), 0) + 1
  INTO next_num
  FROM receipts;
  
  receipt_num := 'R' || LPAD(next_num::text, 6, '0');
  RETURN receipt_num;
END;
$$ LANGUAGE plpgsql;
