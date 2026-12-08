-- Add pin and archive flags for both user and admin/shop sides on conversations
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_is_archived boolean NOT NULL DEFAULT false;

-- Helpful indexes for sorting and filtering
CREATE INDEX IF NOT EXISTS conversations_user_active_idx
  ON public.conversations (user_id, is_archived, is_pinned, last_message_at DESC);

CREATE INDEX IF NOT EXISTS conversations_shop_active_idx
  ON public.conversations (shop_id, admin_is_archived, admin_is_pinned, last_message_at DESC);

-- Ensure users and shop owners can update their own conversations (pin, archive, last_message)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'conversations'
      AND policyname = 'Users can update their own conversations'
  ) THEN
    CREATE POLICY "Users can update their own conversations"
      ON public.conversations
      AS permissive
      FOR UPDATE
      TO public
      USING (
        (auth.uid() = user_id)
        OR (auth.uid() IN (
          SELECT shops.owner_id
          FROM public.shops
          WHERE shops.id = conversations.shop_id
        ))
      )
      WITH CHECK (
        (auth.uid() = user_id)
        OR (auth.uid() IN (
          SELECT shops.owner_id
          FROM public.shops
          WHERE shops.id = conversations.shop_id
        ))
      );
  END IF;
END $$;

-- Ensure users and shop owners can delete their own conversations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'conversations'
      AND policyname = 'Users can delete their own conversations'
  ) THEN
    CREATE POLICY "Users can delete their own conversations"
      ON public.conversations
      AS permissive
      FOR DELETE
      TO public
      USING (
        (auth.uid() = user_id)
        OR (auth.uid() IN (
          SELECT shops.owner_id
          FROM public.shops
          WHERE shops.id = conversations.shop_id
        ))
      );
  END IF;
END $$;

-- Ensure admins can delete any conversation
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'conversations'
      AND policyname = 'Admins can delete all conversations'
  ) THEN
    CREATE POLICY "Admins can delete all conversations"
      ON public.conversations
      AS permissive
      FOR DELETE
      TO public
      USING (
        EXISTS (
          SELECT 1
          FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'::text
        )
      );
  END IF;
END $$;
