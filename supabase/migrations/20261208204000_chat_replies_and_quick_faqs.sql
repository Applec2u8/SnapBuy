-- 1. Add reply_to_id column to messages for message quoting / replies
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES public.messages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS messages_reply_to_id_idx
  ON public.messages (reply_to_id)
  WHERE reply_to_id IS NOT NULL;

-- 2. Create chat_quick_replies table for collapsible Quick FAQs / Quick Replies
CREATE TABLE IF NOT EXISTS public.chat_quick_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_role text NOT NULL CHECK (target_role IN ('user', 'admin')),
  label_en text NOT NULL,
  message_en text NOT NULL,
  label_th text NOT NULL,
  message_th text NOT NULL,
  icon text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_quick_replies_role_order_idx
  ON public.chat_quick_replies (target_role, is_active, sort_order ASC, created_at ASC);

ALTER TABLE public.chat_quick_replies ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated or public can read active quick replies; admins can read all
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'chat_quick_replies'
      AND policyname = 'Read active quick replies'
  ) THEN
    CREATE POLICY "Read active quick replies"
      ON public.chat_quick_replies
      AS permissive
      FOR SELECT
      TO public
      USING (
        is_active = true
        OR EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'::text
        )
      );
  END IF;
END $$;

-- Admins can insert, update, delete quick replies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'chat_quick_replies'
      AND policyname = 'Admins can manage quick replies'
  ) THEN
    CREATE POLICY "Admins can manage quick replies"
      ON public.chat_quick_replies
      AS permissive
      FOR ALL
      TO public
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'::text
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'::text
        )
      );
  END IF;
END $$;

-- Seed default quick replies if table is empty
INSERT INTO public.chat_quick_replies (target_role, label_en, message_en, label_th, message_th, icon, sort_order, is_active)
SELECT * FROM (
  VALUES
    ('user', 'Order Status', 'Hello! I would like to check the status of my order.', 'เช็คสถานะคำสั่งซื้อ', 'สวัสดีครับ/ค่ะ ต้องการสอบถามสถานะคำสั่งซื้อ', 'Package', 1, true),
    ('user', 'Payment / Deposit Issue', 'Hi, I made a payment/deposit and it has not been credited yet.', 'ปัญหาการชำระเงิน / เติมเงิน', 'สวัสดีครับ/ค่ะ โอนเงิน/เติมเงินแล้วแต่ยอดยังไม่เข้า', 'CreditCard', 2, true),
    ('user', 'Account & Security', 'I need help with my account verification or security settings.', 'บัญชีและความปลอดภัย', 'ต้องการความช่วยเหลือเกี่ยวกับบัญชีหรือการยืนยันตัวตน', 'Shield', 3, true),
    ('user', 'Promotions & Coupons', 'Are there any active promotions or discount codes right now?', 'โปรโมชั่นและคูปอง', 'ตอนนี้มีโปรโมชั่นหรือโค้ดส่วนลดอะไรบ้างครับ/คะ?', 'Sparkles', 4, true),
    ('admin', 'Greeting & Assist', 'Hello! How can we help you today?', 'ทักทายลูกค้า', 'สวัสดีค่ะ มีอะไรให้ทางแอดมินช่วยดูแลไหมคะ?', 'Headphones', 1, true),
    ('admin', 'Request Payment Slip', 'Could you please send your payment slip and transaction time so we can verify it?', 'ขอสลิปการโอนเงิน', 'รบกวนคุณลูกค้าส่งสลิปการโอนเงินและเวลาที่โอนเพื่อตรวจสอบสักครู่นะคะ', 'CreditCard', 2, true),
    ('admin', 'Checking Now', 'We are checking this for you now. Please hold on for a moment.', 'กำลังตรวจสอบ', 'ทางเรากำลังตรวจสอบข้อมูลให้คุณลูกค้านะคะ รอสักครู่นะคะ', 'Clock', 3, true),
    ('admin', 'Issue Resolved', 'Your issue has been resolved! Let us know if you need anything else.', 'ดำเนินการเรียบร้อย', 'ดำเนินการแก้ไขเรียบร้อยแล้วค่ะ หากมีข้อสงสัยเพิ่มเติมแจ้งได้เลยนะคะ', 'CheckCircle2', 4, true)
) AS seed(target_role, label_en, message_en, label_th, message_th, icon, sort_order, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.chat_quick_replies LIMIT 1);
