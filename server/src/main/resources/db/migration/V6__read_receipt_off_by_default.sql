-- 已读回执默认关闭：之前已有的设置也统一改成关
UPDATE user_settings SET read_receipt = 0;
