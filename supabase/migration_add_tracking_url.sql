-- Migration to add tracking_url to orders table
ALTER TABLE public.mktplace_feira_user_orders
ADD COLUMN IF NOT EXISTS tracking_url TEXT;

ALTER TABLE public.mktplace_feira_orders
ADD COLUMN IF NOT EXISTS tracking_url TEXT;
