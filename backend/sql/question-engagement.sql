CREATE TABLE IF NOT EXISTS question_votes (
  question_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  value TINYINT NOT NULL CHECK (value IN (-1, 1)),
  PRIMARY KEY (question_id, user_id),
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_views (
  question_id CHAR(36) PRIMARY KEY,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
