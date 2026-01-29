export interface Location {
  id: string;
  name: string;
  address: string;
  is_active: boolean;
  default_price_tier: number;
  discount_1_percentage: number;
  discount_1_enabled: boolean;
  discount_2_percentage: number;
  discount_2_enabled: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface Item {
  id: string;
  name: string;
  description: string;
  category_id: string;
  sku: string;
  base_price: number;
  price_2: number;
  staff_price: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface LocationCategory {
  id: string;
  location_id: string;
  category_id: string;
  is_enabled: boolean;
  sort_order: number;
  created_at: string;
}

export interface LocationItem {
  id: string;
  location_id: string;
  item_id: string;
  price: number;
  price_2: number | null;
  staff_price: number | null;
  is_available: boolean;
  variant_label: string;
  variant_order: number;
  created_at: string;
}

export interface Sale {
  id: string;
  location_id: string;
  sale_number: string;
  subtotal: number;
  tax: number;
  total: number;
  payment_method: string;
  price_tier: number;
  status: string;
  synced: boolean;
  sale_date: string;
  created_at: string;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  category_id: string | null;
  category_name?: string;
  variant_label?: string;
  created_at: string;
}

export interface CartItem {
  item: Item;
  quantity: number;
  price: number;
  price_tier: number;
  variant_label: string;
  location_item_id: string;
}

export interface CategoryWithItems {
  category: Category;
  items: Array<Item & { price: number }>;
}
