/*
  # Fix Locations RLS Policy

  1. Changes
    - Add policy to allow authenticated users to read locations
    - Keep existing policy for anonymous users
  
  2. Security
    - Both anonymous and authenticated users can read locations
    - This is necessary for logged-in cashiers to load their location data
*/

-- Drop existing policy
DROP POLICY IF EXISTS "Allow public read locations" ON locations;

-- Create policy for anonymous users
CREATE POLICY "Allow anonymous read locations"
  ON locations FOR SELECT
  TO anon
  USING (true);

-- Create policy for authenticated users
CREATE POLICY "Allow authenticated read locations"
  ON locations FOR SELECT
  TO authenticated
  USING (true);
