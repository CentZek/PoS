/*
  # Add Discount System to Locations

  ## Overview
  Adds a discount system that allows admins to configure two discount percentages
  per location. Each discount can be enabled or disabled independently.

  ## Changes
  
  ### 1. Table Modifications
  - Add discount columns to `locations` table:
    - `discount_1_percentage` (numeric) - First discount percentage (default 15%)
    - `discount_1_enabled` (boolean) - Whether first discount is active (default false)
    - `discount_2_percentage` (numeric) - Second discount percentage (default 50%)
    - `discount_2_enabled` (boolean) - Whether second discount is active (default false)
  
  ### 2. Data Initialization
  - Set default values for existing locations:
    - Discount 1: 15%
    - Discount 2: 50%
    - Both disabled by default
  
  ### 3. Security
  - Existing RLS policies on locations table continue to apply
  - Only admins can update discount settings
*/

-- Add discount columns to locations table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'locations' AND column_name = 'discount_1_percentage'
  ) THEN
    ALTER TABLE locations ADD COLUMN discount_1_percentage numeric DEFAULT 15 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'locations' AND column_name = 'discount_1_enabled'
  ) THEN
    ALTER TABLE locations ADD COLUMN discount_1_enabled boolean DEFAULT false NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'locations' AND column_name = 'discount_2_percentage'
  ) THEN
    ALTER TABLE locations ADD COLUMN discount_2_percentage numeric DEFAULT 50 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'locations' AND column_name = 'discount_2_enabled'
  ) THEN
    ALTER TABLE locations ADD COLUMN discount_2_enabled boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Set default values for existing locations
UPDATE locations 
SET 
  discount_1_percentage = 15,
  discount_1_enabled = false,
  discount_2_percentage = 50,
  discount_2_enabled = false
WHERE discount_1_percentage IS NULL 
   OR discount_2_percentage IS NULL;

-- Add check constraints to ensure discount percentages are valid
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'discount_1_percentage_valid'
  ) THEN
    ALTER TABLE locations 
      ADD CONSTRAINT discount_1_percentage_valid 
      CHECK (discount_1_percentage >= 0 AND discount_1_percentage <= 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'discount_2_percentage_valid'
  ) THEN
    ALTER TABLE locations 
      ADD CONSTRAINT discount_2_percentage_valid 
      CHECK (discount_2_percentage >= 0 AND discount_2_percentage <= 100);
  END IF;
END $$;
