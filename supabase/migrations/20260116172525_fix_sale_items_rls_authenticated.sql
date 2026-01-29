/*
  # Fix sale_items RLS for authenticated users

  1. Changes
    - Add INSERT policy for authenticated users on sale_items table
    - Add READ policy for authenticated users on sale_items table
    - Ensures that cashiers can insert sale items when syncing offline sales

  2. Security
    - Only authenticated users can insert sale items
    - All authenticated users can read sale items (for reporting)
*/

-- Drop old anon policies if they conflict
DO $$ 
BEGIN
  DROP POLICY IF EXISTS "Allow public insert sale_items" ON sale_items;
  DROP POLICY IF EXISTS "Allow public read sale_items" ON sale_items;
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- Allow authenticated users to insert sale items
CREATE POLICY "Allow authenticated insert sale_items"
  ON sale_items FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Allow authenticated users to read sale items
CREATE POLICY "Allow authenticated read sale_items"
  ON sale_items FOR SELECT
  TO authenticated
  USING (true);