/*
  # Add Admin Management Policies
  
  ## Overview
  Adds policies to allow authenticated admin users to manage categories, items, and location assignments.
  
  ## Details
  
  ### Categories Table
  - Allow authenticated users to INSERT new categories
  - Allow authenticated users to UPDATE existing categories
  - Allow authenticated users to DELETE categories
  
  ### Items Table
  - Allow authenticated users to INSERT new items
  - Allow authenticated users to UPDATE existing items
  - Allow authenticated users to DELETE items
  
  ### Location Categories Table
  - Allow authenticated users to INSERT category assignments
  - Allow authenticated users to DELETE category assignments
  
  ### Location Items Table
  - Allow authenticated users to INSERT item assignments
  - Allow authenticated users to UPDATE item assignments
  - Allow authenticated users to DELETE item assignments
  
  ## Security Notes
  - All policies require authentication
  - These policies allow admin users to manage the POS system configuration
*/

-- Categories table policies
CREATE POLICY "Authenticated users can insert categories"
  ON categories FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update categories"
  ON categories FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete categories"
  ON categories FOR DELETE
  TO authenticated
  USING (true);

-- Items table policies
CREATE POLICY "Authenticated users can insert items"
  ON items FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update items"
  ON items FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete items"
  ON items FOR DELETE
  TO authenticated
  USING (true);

-- Location categories table policies
CREATE POLICY "Authenticated users can insert location_categories"
  ON location_categories FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete location_categories"
  ON location_categories FOR DELETE
  TO authenticated
  USING (true);

-- Location items table policies
CREATE POLICY "Authenticated users can insert location_items"
  ON location_items FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update location_items"
  ON location_items FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete location_items"
  ON location_items FOR DELETE
  TO authenticated
  USING (true);
