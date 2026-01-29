/*
  # Make Username Required

  1. Changes
    - Make username column NOT NULL
    - Ensure username is set during profile creation via trigger
  
  2. Security
    - Maintain existing RLS policies
*/

-- Make username NOT NULL
ALTER TABLE user_profiles ALTER COLUMN username SET NOT NULL;

-- Update the trigger function to set username from email
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, role, username)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'role', 'cashier'),
    SPLIT_PART(NEW.email, '@', 1)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
