IF OBJECTPROPERTY(OBJECT_ID(N'[users]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [users] ON;
INSERT INTO [users] ([id], [full_name], [email], [phone], [city], [created_at], [is_active]) VALUES
  (1, N'Đỗ Nhật Linh', N'kimduyen36@yahoo.com', N'021 2629 1046', N'Tân Uyên', '2025-05-14T05:09:18', 1),
  (2, N'Phạm Hoàng Phát', N'baloc74@hotmail.com', NULL, N'Cần Thơ', '2025-12-14T09:24:23', 0),
  (3, N'Trịnh Minh Hiếu', N'quocquang.trinh91@hotmail.com', N'0235 4271 1872', N'Tân An', '2025-06-25T01:44:40', 1);
IF OBJECTPROPERTY(OBJECT_ID(N'[users]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [users] OFF;

IF OBJECTPROPERTY(OBJECT_ID(N'[products]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [products] ON;
INSERT INTO [products] ([id], [name], [price], [stock]) VALUES
  (1, N'Frozen Bronze Cheese', 410.97, 853),
  (2, N'Electronic Marble Tuna', 358.29, 58);
IF OBJECTPROPERTY(OBJECT_ID(N'[products]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [products] OFF;

IF OBJECTPROPERTY(OBJECT_ID(N'[orders]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [orders] ON;
INSERT INTO [orders] ([id], [user_id], [product_id], [quantity], [status], [ordered_at], [note]) VALUES
  (1, 1, 2, 5, N'cancelled', '2025-08-12T14:04:31', N'a\b & <c>'),
  (2, 2, 1, 5, N'paid', '2025-12-07T06:42:52', N'it''s
new'),
  (3, 2, 1, 4, N'shipped', '2025-08-30T23:28:26', N'it''s
new'),
  (4, 3, 1, 5, N'shipped', '2025-06-05T05:33:48', N'a\b & <c>'),
  (5, 3, 2, 1, N'paid', '2025-02-26T12:45:12', N'a\b & <c>'),
  (6, 3, 2, 4, N'shipped', '2025-01-26T03:47:58', N'a\b & <c>'),
  (7, 3, 2, 5, N'pending', '2025-05-04T18:46:57', N'it''s
new'),
  (8, 3, 2, 1, N'paid', '2025-10-12T11:33:19', N'a\b & <c>');
IF OBJECTPROPERTY(OBJECT_ID(N'[orders]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [orders] OFF;

INSERT INTO [employees] ([id], [manager_id]) VALUES
  (N'97a424a4-32d2-49da-aad2-f1bcc8e1216f', NULL),
  (N'5d2d85af-24ed-4bf2-9241-cf103fad310f', N'97a424a4-32d2-49da-aad2-f1bcc8e1216f'),
  (N'13304d03-0ed3-4cd9-9983-1767143eba32', N'5d2d85af-24ed-4bf2-9241-cf103fad310f');
