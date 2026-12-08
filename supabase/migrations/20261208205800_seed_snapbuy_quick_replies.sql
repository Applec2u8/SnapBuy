-- Replace generic quick-reply presets with SnapBuy-tailored bilingual (TH / EN) presets
-- aligned with Free Quota, 1,000 quota limit, Wallet Top-up, and Guarantee Payments.

DELETE FROM public.chat_quick_replies
WHERE (target_role = 'user' AND label_en IN ('Order Status', 'Payment / Deposit Issue', 'Account & Security', 'Promotions & Coupons'))
   OR (target_role = 'admin' AND label_en IN ('Greeting & Assist', 'Request Payment Slip', 'Checking Now', 'Issue Resolved'));

INSERT INTO public.chat_quick_replies (target_role, label_en, message_en, label_th, message_th, icon, sort_order, is_active)
SELECT v.target_role, v.label_en, v.message_en, v.label_th, v.message_th, v.icon, v.sort_order, v.is_active
FROM (
  VALUES
    -- User Prompts (Request Free Quota MUST be first: sort_order = 1)
    (
      'user',
      'Request Free Quota',
      'Hello! I would like to request a free store quota so I can list products and start receiving orders.',
      'ขอโควตาฟรี',
      'สวัสดีครับ/ค่ะ ต้องการขอรับโควตาฟรีสำหรับร้านค้า เพื่อลงสินค้าและรับออเดอร์ครับ/ค่ะ',
      'Sparkles',
      1,
      true
    ),
    (
      'user',
      'Quota Inquiry',
      'Hi! I have a question about store quotas, product slot limits, and how to redeem a quota code.',
      'สอบถามเรื่องโควตา',
      'สวัสดีครับ/ค่ะ ต้องการสอบถามรายละเอียดเรื่องโควตาร้านค้า ลิมิตจำนวนสินค้า และวิธีใช้งานโค้ดโควตาครับ/ค่ะ',
      'Package',
      2,
      true
    ),
    (
      'user',
      'Top-Up for Order Payments',
      'Hello! Could you guide me on how to top up my wallet balance to pay for orders?',
      'วิธีเติมยอดเงินชำระออเดอร์',
      'สวัสดีครับ/ค่ะ ขอสอบถามวิธีการเติมยอดเงินเข้ากระเป๋า (Wallet Top-up) เพื่อใช้ชำระค่าออเดอร์ครับ/ค่ะ',
      'CreditCard',
      3,
      true
    ),
    (
      'user',
      'Order Guarantee Payment',
      'Hi, I need help with an order guarantee payment and checking its processing status.',
      'ชำระเงินประกันสินค้า (Guarantee)',
      'สวัสดีครับ/ค่ะ ต้องการสอบถามเรื่องการชำระค่าการันตีออเดอร์ (Guarantee Payment) และตรวจสอบสถานะการจัดส่งครับ/ค่ะ',
      'Shield',
      4,
      true
    ),
    (
      'user',
      'Check Order Status',
      'Hello! Could you please help check the status of my order or store item?',
      'ตรวจสอบสถานะออเดอร์',
      'สวัสดีครับ/ค่ะ รบกวนช่วยตรวจสอบสถานะคำสั่งซื้อหรือรายการสินค้าในร้านค้าให้หน่อยครับ/ค่ะ',
      'Truck',
      5,
      true
    ),

    -- Admin Quick Replies
    (
      'admin',
      'How to Top Up for Orders',
      'To top up your Wallet Balance for order or guarantee payments, please transfer to our official payment channel and send your transfer slip along with your account email/username right here. Our admin team will verify and credit your balance immediately.',
      'วิธีเติมยอดเงินชำระออเดอร์',
      'สำหรับขั้นตอนการเติมยอดเงินเข้ากระเป๋า (Wallet Top-up) เพื่อชำระค่าออเดอร์/ค่าการันตี คุณลูกค้าสามารถโอนยอดเข้าบัญชีตามช่องทางที่แจ้ง แล้วส่งสลิปพร้อมอีเมล/ชื่อผู้ใช้ในแชทนี้ได้เลยค่ะ แอดมินจะตรวจสอบและเติมยอดเข้า Account Balance ให้ทันทีค่ะ',
      'CreditCard',
      1,
      true
    ),
    (
      'admin',
      'Quota Details (1,000 Limit)',
      'Store Quota Details: Quotas unlock product listing slots for your shop, supporting up to a maximum limit of 1,000 items. You can redeem your quota code anytime under Seller Center > Quota or Settings.',
      'รายละเอียดโควตา & ลิมิต 1,000 รายการ',
      'รายละเอียดโควตาร้านค้า: โควตาใช้สำหรับปลดล็อกจำนวนรายการสินค้าในร้านค้า โดยระบบรองรับลิมิตโควตาสูงสุดได้ถึง 1,000 รายการค่ะ คุณลูกค้าสามารถนำโค้ดโควตาไปกรอกเปิดใช้งานได้ที่หน้า Seller Center > เมนู Quota หรือ Settings ได้เลยนะคะ',
      'Package',
      2,
      true
    ),
    (
      'admin',
      'Free Quota Activated (Up to 1,000)',
      'Your free store quota has been activated! You can now head straight to your storefront/Seller Center to list products and receive or process free orders up to 1,000 items right away. Let us know if you need any help getting started!',
      'ส่งโควตาฟรีแล้ว / วิธีใช้งาน',
      'แอดมินเปิดใช้งาน/ส่งโควตาฟรีให้ร้านค้าของคุณลูกค้าเรียบร้อยแล้วนะคะ สามารถเข้าไปเพิ่มหรือนำเข้าสินค้าที่หน้าร้านบนหน้าเว็บและเริ่มรับ-จัดการออเดอร์ฟรีได้ทันทีสูงสุดถึง 1,000 รายการเลยค่ะ หากติดขัดขั้นตอนไหนแจ้งแอดมินได้ตลอดเลยนะคะ',
      'CheckCircle2',
      3,
      true
    ),
    (
      'admin',
      'Checking Your Request',
      'Thank you! We have received your details and are checking your quota or balance status now. Please hold on for a moment.',
      'กำลังตรวจสอบข้อมูลให้สักครู่',
      'แอดมินได้รับข้อมูลแล้วนะคะ กำลังตรวจสอบรายการโควตา/ยอดเงินให้คุณลูกค้าสักครู่ค่ะ',
      'Clock',
      4,
      true
    )
) AS v(target_role, label_en, message_en, label_th, message_th, icon, sort_order, is_active)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.chat_quick_replies existing
  WHERE existing.target_role = v.target_role
    AND existing.label_en = v.label_en
);
