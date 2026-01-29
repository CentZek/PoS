/*
  # Add Locations Update Policy

  1. Overview
    Adds a policy to allow authenticated users to update locations.

  2. Changes
    - Add UPDATE policy for `locations` table

  3. Security
    - Authenticated users can update all location fields including discount settings
    - This allows admin users to manage location configurations
*/

-- Add update policy for locations table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'locations'
      AND policyname = 'Authenticated users can update locations'
  ) THEN
    CREATE POLICY "Authenticated users can update locations"
      ON locations FOR UPDATE
      TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;