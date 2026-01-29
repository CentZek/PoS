/*
  # Fix RLS Policies for Authenticated Users

  1. Changes
    - Add policies to allow authenticated users to read categories
    - Add policies to allow authenticated users to read items
    - Add policies to allow authenticated users to read location_categories
    - Add policies to allow authenticated users to read location_items
  
  2. Security
    - Both anonymous and authenticated users can read catalog data
    - This is necessary for logged-in cashiers to load products and categories
*/

-- Categories
DROP POLICY IF EXISTS "Allow authenticated read categories" ON categories;
CREATE POLICY "Allow authenticated read categories"
  ON categories FOR SELECT
  TO authenticated
  USING (true);

-- Items
DROP POLICY IF EXISTS "Allow authenticated read items" ON items;
CREATE POLICY "Allow authenticated read items"
  ON items FOR SELECT
  TO authenticated
  USING (true);

-- Location Categories
DROP POLICY IF EXISTS "Allow authenticated read location_categories" ON location_categories;
CREATE POLICY "Allow authenticated read location_categories"
  ON location_categories FOR SELECT
  TO authenticated
  USING (true);

-- Location Items
DROP POLICY IF EXISTS "Allow authenticated read location_items" ON location_items;
CREATE POLICY "Allow authenticated read location_items"
  ON location_items FOR SELECT
  TO authenticated
  USING (true);
