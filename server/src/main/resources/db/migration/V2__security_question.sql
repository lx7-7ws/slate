-- 密保问题：忘记密码时用答案重置密码
ALTER TABLE users ADD COLUMN security_question    VARCHAR(255);
ALTER TABLE users ADD COLUMN security_answer_hash VARCHAR(100);
