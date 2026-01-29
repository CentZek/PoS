/*
  # Add Payment Method Support to Exchange Rates

  ## Overview
  Extends the exchange_rates table to support different rates based on payment method.
  This allows USD to have different rates for card payments (1320 IQD) vs cash payments (1350 IQD).

  ## Changes
  
  ### 1. Table Structure
  - Add `payment_method` column to exchange_rates table
  - Values: 'card' | 'cash' | 'all' (default)
  - Most currencies use 'all', but USD can have separate rates
  
  ### 2. Unique Constraint
  - Drop old unique constraint on currency_code alone
  - Add new unique constraint on (currency_code, payment_method)
  
  ### 3. Data Migration
  - Update existing USD rate to be for 'cash' (1350 IQD)
  - Add new USD rate for 'card' (1320 IQD)
  - Update other currencies to use 'all' payment method
  
  ### 4. Security
  - Existing RLS policies continue to work
  
  ## Performance
  - Add index on (currency_code, payment_method) for faster lookups
*/

-- Add payment_method column to exchange_rates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'exchange_rates' AND column_name = 'payment_method'
  ) THEN
    ALTER TABLE exchange_rates ADD COLUMN payment_method text DEFAULT 'all' NOT NULL;
  END IF;
END $$;

-- Drop the old unique constraint if it exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'exchange_rates_currency_code_key'
  ) THEN
    ALTER TABLE exchange_rates DROP CONSTRAINT exchange_rates_currency_code_key;
  END IF;
END $$;

-- Add new unique constraint on currency_code and payment_method
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'exchange_rates_currency_payment_key'
  ) THEN
    ALTER TABLE exchange_rates ADD CONSTRAINT exchange_rates_currency_payment_key 
      UNIQUE (currency_code, payment_method);
  END IF;
END $$;

-- Update existing records to use 'all' payment method
UPDATE exchange_rates 
SET payment_method = 'all' 
WHERE currency_code IN ('IQD', 'EUR', 'GBP');

-- Update existing USD rate to be for cash and set the correct rate
UPDATE exchange_rates 
SET payment_method = 'cash',
    rate_to_iqd = 1350
WHERE currency_code = 'USD';

-- Insert USD card rate if it doesn't exist
INSERT INTO exchange_rates (currency_code, rate_to_iqd, symbol, denominations, is_active, payment_method)
VALUES ('USD', 1320, '$', '[1, 5, 10, 20, 50, 100]'::jsonb, true, 'card')
ON CONFLICT (currency_code, payment_method) DO UPDATE
SET rate_to_iqd = 1320;

-- Create index for faster lookups by currency and payment method
CREATE INDEX IF NOT EXISTS idx_exchange_rates_currency_payment 
  ON exchange_rates(currency_code, payment_method);
