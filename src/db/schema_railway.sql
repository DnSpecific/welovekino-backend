-- ===========================================
-- WeLoveKino — Schema MySQL
-- ===========================================

-- -------------------------------------------
-- USERS
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            CHAR(36)      NOT NULL DEFAULT (UUID()),
  username      VARCHAR(50)   NOT NULL UNIQUE,
  email         VARCHAR(255)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,
  bio           TEXT,
  avatar_url    VARCHAR(500),
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

-- -------------------------------------------
-- GENRES  (sincronizados desde TMDB)
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS genres (
  id    INT          NOT NULL,
  name  VARCHAR(100) NOT NULL,
  PRIMARY KEY (id)
);

-- -------------------------------------------
-- MOVIES  (importadas bajo demanda desde TMDB)
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS movies (
  id            CHAR(36)      NOT NULL DEFAULT (UUID()),
  tmdb_id       INT           NOT NULL UNIQUE,
  title         VARCHAR(255)  NOT NULL,
  release_date  DATE,
  description   TEXT,
  poster_url    VARCHAR(500),
  duration_min  INT,
  avg_rating    DECIMAL(3,2)  DEFAULT 0.00,
  PRIMARY KEY (id),
  INDEX idx_tmdb_id (tmdb_id)
);

-- -------------------------------------------
-- MOVIE_GENRES  (relación N:M)
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS movie_genres (
  movie_id  CHAR(36) NOT NULL,
  genre_id  INT      NOT NULL,
  PRIMARY KEY (movie_id, genre_id),
  FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE
);

-- -------------------------------------------
-- FOLLOWS  (seguimiento unidireccional)
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS follows (
  id            CHAR(36)  NOT NULL DEFAULT (UUID()),
  follower_id   CHAR(36)  NOT NULL,   -- quien sigue
  following_id  CHAR(36)  NOT NULL,   -- a quien se sigue
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_follow (follower_id, following_id),
  FOREIGN KEY (follower_id)  REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_following (following_id)
);

-- -------------------------------------------
-- REVIEWS
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  id          CHAR(36)      NOT NULL DEFAULT (UUID()),
  user_id     CHAR(36)      NOT NULL,
  movie_id    CHAR(36)      NOT NULL,
  rating      DECIMAL(2,1)  NOT NULL CHECK (rating >= 0.5 AND rating <= 5.0),
  body        TEXT,
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_movie (user_id, movie_id),
  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
  FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  INDEX idx_reviews_movie (movie_id),
  INDEX idx_reviews_user  (user_id)
);

-- -------------------------------------------
-- TRIGGER: recalcula avg_rating tras INSERT
-- -------------------------------------------
DELIMITER $$
CREATE TRIGGER after_review_insert
AFTER INSERT ON reviews
FOR EACH ROW
BEGIN
  UPDATE movies
  SET avg_rating = (
    SELECT ROUND(AVG(rating), 2) FROM reviews WHERE movie_id = NEW.movie_id
  )
  WHERE id = NEW.movie_id;
END$$

CREATE TRIGGER after_review_update
AFTER UPDATE ON reviews
FOR EACH ROW
BEGIN
  UPDATE movies
  SET avg_rating = (
    SELECT ROUND(AVG(rating), 2) FROM reviews WHERE movie_id = NEW.movie_id
  )
  WHERE id = NEW.movie_id;
END$$

CREATE TRIGGER after_review_delete
AFTER DELETE ON reviews
FOR EACH ROW
BEGIN
  UPDATE movies
  SET avg_rating = (
    SELECT COALESCE(ROUND(AVG(rating), 2), 0)
    FROM reviews WHERE movie_id = OLD.movie_id
  )
  WHERE id = OLD.movie_id;
END$$
DELIMITER ;
