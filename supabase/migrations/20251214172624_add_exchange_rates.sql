/*
  # Add Exchange Rates System

  1. New Tables
    - `exchange_rates`
      - `id` (uuid, primary key)
      - `currency_code` (text, unique) - USD, EUR, GBP, IQD
      - `rate_to_iqd` (numeric) - Exchange rate to Iraqi Dinar
      - `symbol` (text) - Currency symbol ($, €, £, IQD)
      - `denominations` (jsonb) - Array of available denominations
      - `is_active` (boolean) - Whether this currency is enabled
      - `updated_at` (timestamptz)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on exchange_rates table
    - All authenticated users can read rates
    - Only admins can update rates

  3. Seed Data
    - Insert default exchange rates
*/

-- Create exchange_rates table
CREATE TABLE IF NOT EXISTS exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency_code text UNIQUE NOT NULL,
  rate_to_iqd numeric NOT NULL DEFAULT 1,
  symbol text NOT NULL,
  denominations jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean DEFAULT true,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read exchange rates
CREATE POLICY "Authenticated users can read exchange rates"
  ON exchange_rates
  FOR SELECT
  TO authenticated
  USING (true);

-- Only admins can update exchange rates
CREATE POLICY "Admins can update exchange rates"
  ON exchange_rates
  FOR UPDATE
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Only admins can insert exchange rates
CREATE POLICY "Admins can insert exchange rates"
  ON exchange_rates
  FOR INSERT
  TO authenticated
  WITH CHECK (is_admin());

-- Insert default exchange rates with denominations
INSERT INTO exchange_rates (currency_code, rate_to_iqd, symbol, denominations, is_active)
VALUES 
  ('IQD', 1, 'IQD', '[250, 500, 1000, 5000, 10000, 25000, 50000]'::jsonb, true),
  ('USD', 1350, '$', '[1, 5, 10, 20, 50, 100]'::jsonb, true),
  ('EUR', 1400, '€', '[5, 10, 20, 50, 100, 200]'::jsonb, true),
  ('GBP', 1450, '£', '[5, 10, 20, 50]'::jsonb, true)
ON CONFLICT (currency_code) DO NOTHING;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_exchange_rates_currency ON exchange_rates(currency_code);
CREATE INDEX IF NOT EXISTS idx_exchange_rates_active ON exchange_rates(is_active);

-- Function to update timestamp
CREATE OR REPLACE FUNCTION update_exchange_rate_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update timestamp
DROP TRIGGER IF EXISTS exchange_rates_updated_at ON exchange_rates;
CREATE TRIGGER exchange_rates_updated_at
  BEFORE UPDATE ON exchange_rates
  FOR EACH ROW
  EXECUTE FUNCTION update_exchange_rate_timestamp();
