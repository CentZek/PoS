/*
  # Point of Sale System Schema
  
  1. New Tables
    - `locations`
      - `id` (uuid, primary key)
      - `name` (text) - Store name
      - `address` (text) - Store address
      - `is_active` (boolean) - Whether location is active
      - `created_at` (timestamptz)
      
    - `categories`
      - `id` (uuid, primary key)
      - `name` (text) - Category name
      - `color` (text) - Display color for category button
      - `icon` (text) - Icon name for category
      - `sort_order` (integer) - Display order
      - `created_at` (timestamptz)
      
    - `items`
      - `id` (uuid, primary key)
      - `name` (text) - Item name
      - `description` (text) - Item description
      - `category_id` (uuid) - Reference to categories
      - `sku` (text) - Stock keeping unit
      - `base_price` (decimal) - Default price
      - `is_active` (boolean) - Whether item is active
      - `created_at` (timestamptz)
      
    - `location_categories`
      - `id` (uuid, primary key)
      - `location_id` (uuid) - Reference to locations
      - `category_id` (uuid) - Reference to categories
      - `is_enabled` (boolean) - Whether category is shown at this location
      - `sort_order` (integer) - Display order at this location
      - `created_at` (timestamptz)
      
    - `location_items`
      - `id` (uuid, primary key)
      - `location_id` (uuid) - Reference to locations
      - `item_id` (uuid) - Reference to items
      - `price` (decimal) - Price at this location
      - `is_available` (boolean) - Whether item is available at this location
      - `created_at` (timestamptz)
      
    - `sales`
      - `id` (uuid, primary key)
      - `location_id` (uuid) - Reference to locations
      - `sale_number` (text) - Human readable sale number
      - `subtotal` (decimal) - Subtotal before tax
      - `tax` (decimal) - Tax amount
      - `total` (decimal) - Total amount
      - `payment_method` (text) - cash, card, etc.
      - `status` (text) - completed, pending, refunded
      - `synced` (boolean) - Whether synced to server (for offline mode)
      - `sale_date` (timestamptz) - When sale occurred
      - `created_at` (timestamptz)
      
    - `sale_items`
      - `id` (uuid, primary key)
      - `sale_id` (uuid) - Reference to sales
      - `item_id` (uuid) - Reference to items
      - `item_name` (text) - Item name at time of sale
      - `quantity` (integer) - Quantity sold
      - `unit_price` (decimal) - Price per unit at time of sale
      - `subtotal` (decimal) - Total for this line item
      - `created_at` (timestamptz)
      
  2. Security
    - Enable RLS on all tables
    - Add policies for authenticated users to manage data
*/

-- Create locations table
CREATE TABLE IF NOT EXISTS locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text DEFAULT '',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Create categories table
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  color text DEFAULT '#3b82f6',
  icon text DEFAULT 'Package',
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Create items table
CREATE TABLE IF NOT EXISTS items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  category_id uuid REFERENCES categories(id) ON DELETE CASCADE,
  sku text DEFAULT '',
  base_price decimal(10,2) DEFAULT 0.00,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Create location_categories table
CREATE TABLE IF NOT EXISTS location_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid REFERENCES locations(id) ON DELETE CASCADE,
  category_id uuid REFERENCES categories(id) ON DELETE CASCADE,
  is_enabled boolean DEFAULT true,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  UNIQUE(location_id, category_id)
);

-- Create location_items table
CREATE TABLE IF NOT EXISTS location_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid REFERENCES locations(id) ON DELETE CASCADE,
  item_id uuid REFERENCES items(id) ON DELETE CASCADE,
  price decimal(10,2) NOT NULL,
  is_available boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  UNIQUE(location_id, item_id)
);

-- Create sales table
CREATE TABLE IF NOT EXISTS sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  sale_number text NOT NULL,
  subtotal decimal(10,2) DEFAULT 0.00,
  tax decimal(10,2) DEFAULT 0.00,
  total decimal(10,2) DEFAULT 0.00,
  payment_method text DEFAULT 'cash',
  status text DEFAULT 'completed',
  synced boolean DEFAULT true,
  sale_date timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

-- Create sale_items table
CREATE TABLE IF NOT EXISTS sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid REFERENCES sales(id) ON DELETE CASCADE,
  item_id uuid REFERENCES items(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  quantity integer DEFAULT 1,
  unit_price decimal(10,2) NOT NULL,
  subtotal decimal(10,2) NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;

-- Create policies for public access (adjust based on your auth requirements)
-- For now, allowing public access for ease of use. In production, add proper auth.

CREATE POLICY "Allow public read locations"
  ON locations FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public read categories"
  ON categories FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public read items"
  ON items FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public read location_categories"
  ON location_categories FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public read location_items"
  ON location_items FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public insert sales"
  ON sales FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public read sales"
  ON sales FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public insert sale_items"
  ON sale_items FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public read sale_items"
  ON sale_items FOR SELECT
  TO anon
  USING (true);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_items_category_id ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_location_categories_location_id ON location_categories(location_id);
CREATE INDEX IF NOT EXISTS idx_location_categories_category_id ON location_categories(category_id);
CREATE INDEX IF NOT EXISTS idx_location_items_location_id ON location_items(location_id);
CREATE INDEX IF NOT EXISTS idx_location_items_item_id ON location_items(item_id);
CREATE INDEX IF NOT EXISTS idx_sales_location_id ON sales(location_id);
CREATE INDEX IF NOT EXISTS idx_sales_sale_date ON sales(sale_date);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);