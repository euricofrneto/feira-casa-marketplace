-- ═══════════════════════════════════════════════════════════════════════════
-- USER COMPLIANCE & CONSENT MIGRATION
-- LGPD compliant: terms acceptance, communication consent, revocation
-- Applies to: B2C consumers (userb2c), vendors (partners), chefs (partners)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. B2C CONSUMERS — compliance columns
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_userb2c
  -- Terms of Service
  ADD COLUMN IF NOT EXISTS terms_accepted          BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS terms_accepted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version           TEXT,        -- e.g. "v2.1-2024-01"
  ADD COLUMN IF NOT EXISTS privacy_accepted        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_version         TEXT,

  -- Communication consent (WhatsApp + email + Instagram/Google retargeting)
  ADD COLUMN IF NOT EXISTS marketing_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketing_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_revoked_at TIMESTAMPTZ,  -- LGPD revocation
  ADD COLUMN IF NOT EXISTS whatsapp_consent        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_number         TEXT,        -- stored with consent

  -- Tracking & analytics consent (for Instagram Pixel / Google Ads)
  ADD COLUMN IF NOT EXISTS analytics_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS analytics_consent_at    TIMESTAMPTZ,

  -- Account metadata
  ADD COLUMN IF NOT EXISTS last_login_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signup_ip               TEXT,
  ADD COLUMN IF NOT EXISTS signup_user_agent       TEXT,
  ADD COLUMN IF NOT EXISTS signup_source           TEXT;        -- web | app | instagram | google

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. PARTNERS (vendors, chefs) — same compliance columns
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS terms_accepted          BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS terms_accepted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version           TEXT,
  ADD COLUMN IF NOT EXISTS privacy_accepted        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_version         TEXT,
  ADD COLUMN IF NOT EXISTS marketing_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketing_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_consent        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS analytics_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS analytics_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signup_ip               TEXT,
  ADD COLUMN IF NOT EXISTS signup_source           TEXT;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. CONSENT LOG — immutable audit trail of every consent change
--    Required for LGPD: must prove when user consented / revoked
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_consent_log (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID    NOT NULL,             -- auth.users.id
  user_type    TEXT    NOT NULL,             -- UC | US | UR
  display_id   TEXT,                         -- UC-00001234
  consent_type TEXT    NOT NULL,             -- terms | privacy | marketing | whatsapp | analytics
  action       TEXT    NOT NULL,             -- accepted | revoked
  version      TEXT,                         -- terms/privacy version string
  ip_address   TEXT,
  user_agent   TEXT,
  source       TEXT,                         -- web | app | admin_import
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_consent_log ENABLE ROW LEVEL SECURITY;

-- User can read their own consent log
CREATE POLICY "consent_log_owner" ON public.mktplace_feira_consent_log
  FOR SELECT USING (user_id = auth.uid());

-- Only service role can INSERT (server-side only)
CREATE POLICY "consent_log_insert_service" ON public.mktplace_feira_consent_log
  FOR INSERT WITH CHECK (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_consent_log_user ON public.mktplace_feira_consent_log (user_id);
CREATE INDEX IF NOT EXISTS idx_consent_log_type ON public.mktplace_feira_consent_log (consent_type, action);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. USER ACTIVITY LOGS — for analytics, funnel mapping, campaign attribution
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_activity (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID,                          -- NULL for anonymous
  session_id   TEXT    NOT NULL,
  display_id   TEXT,
  user_type    TEXT,                          -- UC | US | UR | anonymous
  event_type   TEXT    NOT NULL,
  -- signup | login | logout | view_product | add_to_cart | remove_from_cart
  -- begin_checkout | complete_order | apply_coupon | search | view_fair | view_vendor
  -- page_view | click_banner | click_promo
  event_data   JSONB   DEFAULT '{}',          -- {product_id, fair_id, search_term, page_url, ...}
  page_url     TEXT,
  referrer     TEXT,
  utm_source   TEXT,                          -- instagram | google | whatsapp | direct
  utm_medium   TEXT,
  utm_campaign TEXT,
  ip_address   TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Partitioned by month for scale (optional — remove PARTITION if Supabase tier doesn't support)
CREATE INDEX IF NOT EXISTS idx_activity_user      ON public.mktplace_feira_user_activity (user_id);
CREATE INDEX IF NOT EXISTS idx_activity_session   ON public.mktplace_feira_user_activity (session_id);
CREATE INDEX IF NOT EXISTS idx_activity_event     ON public.mktplace_feira_user_activity (event_type);
CREATE INDEX IF NOT EXISTS idx_activity_created   ON public.mktplace_feira_user_activity (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_utm       ON public.mktplace_feira_user_activity (utm_source, utm_campaign);

-- RLS: only service_role inserts; users can read their own
ALTER TABLE public.mktplace_feira_user_activity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "activity_owner_read" ON public.mktplace_feira_user_activity
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "activity_insert_service" ON public.mktplace_feira_user_activity
  FOR INSERT WITH CHECK (auth.role() = 'service_role');


-- ─────────────────────────────────────────────────────────────────────────────
-- 5. CURRENT TERMS VERSIONS — admin manages what the current versions are
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_terms_versions (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  type         TEXT    NOT NULL UNIQUE,       -- terms_of_service | privacy_policy
  version      TEXT    NOT NULL,             -- v2.1-2024-01
  content_url  TEXT,                         -- link to full text
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Seed current versions
INSERT INTO public.mktplace_feira_terms_versions (type, version, effective_at)
VALUES
  ('terms_of_service', 'v1.0-2025-01', NOW()),
  ('privacy_policy',   'v1.0-2025-01', NOW())
ON CONFLICT (type) DO NOTHING;
