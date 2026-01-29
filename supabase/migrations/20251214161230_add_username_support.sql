/*
  # Add Username Support

  1. Changes
    - Add username column to user_profiles table
    - Add unique constraint on username
    - Update existing users with usernames
  
  2. Security
    - Maintain existing RLS policies
*/

-- Add username column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN username text UNIQUE;
  END IF;
END $$;

-- Update existing users with usernames
UPDATE user_profiles SET username = 'admin' WHERE email = 'admin@pos.local';
UPDATE user_profiles SET username = 'k1' WHERE email = 'k1@pos.local';
UPDATE user_profiles SET username = 'k2' WHERE email = 'k2@pos.local';
UPDATE user_profiles SET username = 'k3' WHERE email = 'k3@pos.local';
