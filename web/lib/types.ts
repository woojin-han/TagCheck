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
  median_90: number | null;            // 최근 90일 지불가 중앙값
  real_discount_median: number | null; // 90일 중앙값 대비 할인율
  pct_rank_90: number | null;          // 90일 중 지금보다 싼 날의 비율 (0 = 가장 쌈)
  raised_before_sale: boolean;         // 할인 직전 35일 안에 가격을 올렸다가 내림
  raised_peak: number | null;          // 그때의 최고가
  ref_source: 'effective' | 'p5' | 'before_raise' | null; // 기준가(base_price) 출처
  pay_price: number | null;            // 지금 실제로 내는 돈 (쿠폰가가 있으면 쿠폰가)
  coupon_price: number | null;         // 지금 쿠폰가
}

export interface PricePoint {
  collected_date: string;
  sale_price: number;
  list_price: number;
  coupon_price: number | null;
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
