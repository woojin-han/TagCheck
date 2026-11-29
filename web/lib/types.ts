export type Grade = 'real' | 'normal' | 'inflated' | 'insufficient';
export type Category = 'shoes' | 'top' | 'bottom' | 'outer' | 'etc';

/** product_cards 뷰 한 줄 (supabase/003_web.sql) */
export interface ProductCard {
  id: number;
  platform: string;
  name: string;
  brand: string;
  category: Category;
  list_price: number;
  current_price: number;
  image_url: string | null;
  product_url: string;
  is_soldout: boolean;
  model_id: number | null;
  all_time_low: number;
  all_time_low_date: string;
  base_price: number;
  display_discount: number;
  real_discount: number;
  list_price_day_ratio: number;
  days_collected: number;
  first_collected_date: string;
  trust_grade: Grade;
  ai_summary: string | null;
  is_all_time_low: boolean;
  is_demo: boolean;
  sticker_count: number;
  cur_since: string;
  prev_price: number | null;
  prev_since: string | null;
  last_date: string;
}

export interface PricePoint {
  collected_date: string;
  sale_price: number;
  list_price: number;
}

export interface Watch {
  id: number;
  product_id: number;
  target_price: number;
  notify_target: boolean;
  notify_low: boolean;
}

export interface Notification {
  id: number;
  product_id: number;
  type: 'target_price' | 'all_time_low';
  message: string;
  price: number;
  is_read: boolean;
  created_at: string;
}
