/*
  # Fix Sales RLS Policy for Authenticated Users

  1. Changes
    - Add policy to allow authenticated users to insert sales
    - Add policy to allow authenticated users to read sales
  
  2. Security
    - Both anonymous and authenticated users can insert and read sales
    - This is necessary for logged-in cashiers to process sales
*/

-- Allow authenticated users to insert sales
DROP POLICY IF EXISTS "Allow authenticated insert sales" ON sales;
CREATE POLICY "Allow authenticated insert sales"
  ON sales FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Allow authenticated users to read sales
DROP POLICY IF EXISTS "Allow authenticated read sales" ON sales;
CREATE POLICY "Allow authenticated read sales"
  ON sales FOR SELECT
  TO authenticated
  USING (true);
