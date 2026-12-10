-- Ensure currency_settings row exists in public.site_settings and enable Supabase Realtime broadcasts
INSERT INTO public.site_settings (key, value)
VALUES (
  'currency_settings',
  jsonb_build_object(
    'is_currency_enabled', false,
    'rate_mode', 'live',
    'manual_rate', 35.0,
    'cached_live_rate', 35.0,
    'last_synced_at', null
  )
)
ON CONFLICT (key) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
