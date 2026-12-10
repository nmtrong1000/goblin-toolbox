INSERT INTO "users" ("id", "full_name", "email", "phone", "city", "created_at", "is_active") OVERRIDING SYSTEM VALUE VALUES
  (1, 'Đỗ Nhật Linh', 'kimduyen36@yahoo.com', '021 2629 1046', 'Tân Uyên', '2025-05-14 05:09:18', TRUE),
  (2, 'Phạm Hoàng Phát', 'baloc74@hotmail.com', NULL, 'Cần Thơ', '2025-12-14 09:24:23', FALSE),
  (3, 'Trịnh Minh Hiếu', 'quocquang.trinh91@hotmail.com', '0235 4271 1872', 'Tân An', '2025-06-25 01:44:40', TRUE);
SELECT setval(pg_get_serial_sequence('"users"', 'id'), (SELECT MAX("id") FROM "users"));

INSERT INTO "products" ("id", "name", "price", "stock") OVERRIDING SYSTEM VALUE VALUES
  (1, 'Frozen Bronze Cheese', 410.97, 853),
  (2, 'Electronic Marble Tuna', 358.29, 58);
SELECT setval(pg_get_serial_sequence('"products"', 'id'), (SELECT MAX("id") FROM "products"));

INSERT INTO "orders" ("id", "user_id", "product_id", "quantity", "status", "ordered_at", "note") OVERRIDING SYSTEM VALUE VALUES
  (1, 1, 2, 5, 'cancelled', '2025-08-12 14:04:31', 'a\b & <c>'),
  (2, 2, 1, 5, 'paid', '2025-12-07 06:42:52', 'it''s
new'),
  (3, 2, 1, 4, 'shipped', '2025-08-30 23:28:26', 'it''s
new'),
  (4, 3, 1, 5, 'shipped', '2025-06-05 05:33:48', 'a\b & <c>'),
  (5, 3, 2, 1, 'paid', '2025-02-26 12:45:12', 'a\b & <c>'),
  (6, 3, 2, 4, 'shipped', '2025-01-26 03:47:58', 'a\b & <c>'),
  (7, 3, 2, 5, 'pending', '2025-05-04 18:46:57', 'it''s
new'),
  (8, 3, 2, 1, 'paid', '2025-10-12 11:33:19', 'a\b & <c>');
SELECT setval(pg_get_serial_sequence('"orders"', 'id'), (SELECT MAX("id") FROM "orders"));

INSERT INTO "employees" ("id", "manager_id") VALUES
  ('97a424a4-32d2-49da-aad2-f1bcc8e1216f', NULL),
  ('5d2d85af-24ed-4bf2-9241-cf103fad310f', '97a424a4-32d2-49da-aad2-f1bcc8e1216f'),
  ('13304d03-0ed3-4cd9-9983-1767143eba32', '5d2d85af-24ed-4bf2-9241-cf103fad310f');
