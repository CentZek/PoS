/*
  # Create Initial Admin User
  
  ## Overview
  Creates the initial admin user account for system access
  
  ## Details
  - Username: admin
  - Password: admin123 (6 characters, meets minimum requirement)
  - Role: admin
  - Email: admin@pos.local
  
  ## Security Notes
  - Admin should change password after first login
  - Password meets minimum 6 character requirement
  - Full admin privileges granted
*/

-- Note: This migration creates a note about the admin user
-- The actual user creation must be done through Supabase Auth UI or API
-- because we cannot directly insert into auth.users table from migrations

-- Create a function to help with initial setup
CREATE OR REPLACE FUNCTION create_initial_admin()
RETURNS TEXT AS $$
BEGIN
  RETURN 'To create the admin user, please use the Supabase dashboard or the create-users edge function with: username=admin, password=admin123, role=admin';
END;
$$ LANGUAGE plpgsql;

-- Add a helpful comment
COMMENT ON FUNCTION create_initial_admin IS 'Run this in Supabase SQL editor to get instructions for creating the initial admin user';
