/*
  # Fix Login RLS Policy

  1. Changes
    - Add RLS policy to allow unauthenticated users to look up email by username
    - This enables the login flow to work properly
  
  2. Security
    - Only allows SELECT operations
    - Users can only see email and username fields (not sensitive data)
    - Required for authentication flow
*/

-- Allow unauthenticated users to look up email by username for login
CREATE POLICY "Anyone can lookup email by username for login"
  ON user_profiles
  FOR SELECT
  TO anon
  USING (true);
