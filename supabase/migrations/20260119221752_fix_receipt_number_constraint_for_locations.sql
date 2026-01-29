/*
  # Fix Receipt Number Constraint for Location-Based Numbering

  ## Overview
  Updates the receipt_number_format constraint to accept both old and new formats.
  The old format (R000001) was used before location-based numbering was introduced.
  The new format (K10001, K20002, etc.) is location-based.

  ## Changes

  ### 1. Updated Constraint
  - Drop existing receipt_number_format constraint
  - Create new constraint that accepts both formats:
    - Old format: R[0-9]{6} (e.g., R000001)
    - New format: K[1-7][0-9]{4} (e.g., K10001, K30015)
  
  ## Why This Is Needed
  The location-based receipt system was introduced in migration 20260118142241,
  but the receipt_number_format constraint from migration 20251214163244 was never updated.
  This caused syncing to fail with error: "new row for relation receipts violates check constraint receipt_number_format"
  
  ## Backward Compatibility
  - Supports both old (R-prefix) and new (location-based) receipt numbers
  - No data migration needed - existing receipts remain valid
*/

-- Drop the old constraint
ALTER TABLE receipts DROP CONSTRAINT IF EXISTS receipt_number_format;

-- Add new constraint that accepts both formats
ALTER TABLE receipts 
ADD CONSTRAINT receipt_number_format 
CHECK (receipt_number ~ '^(R[0-9]{6}|K[1-7][0-9]{4})$');

-- Add comment explaining the constraint
COMMENT ON CONSTRAINT receipt_number_format ON receipts IS 
'Validates receipt number format: R000001 (legacy) or K10001 (location-based for K1-K7)';
