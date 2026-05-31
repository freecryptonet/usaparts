CREATE TABLE makes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  slug VARCHAR(64) NOT NULL UNIQUE
);
CREATE TABLE models (
  id INT AUTO_INCREMENT PRIMARY KEY,
  make_id INT NOT NULL,
  name VARCHAR(96) NOT NULL,
  slug VARCHAR(96) NOT NULL,
  UNIQUE KEY uq_model (make_id, slug),
  FOREIGN KEY (make_id) REFERENCES makes(id)
);
CREATE TABLE generations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  model_id INT NOT NULL,
  year_start SMALLINT NOT NULL,
  year_end SMALLINT NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  FOREIGN KEY (model_id) REFERENCES models(id)
);
CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(96) NOT NULL,
  slug VARCHAR(96) NOT NULL UNIQUE,
  ebay_category_id VARCHAR(16)
);
CREATE TABLE parts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  oem_number VARCHAR(64) NOT NULL,
  oem_number_norm VARCHAR(64) NOT NULL UNIQUE,
  description VARCHAR(255),
  category_id INT,
  FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE TABLE part_cross_refs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_id INT NOT NULL,
  equivalent_number VARCHAR(64) NOT NULL,
  source VARCHAR(96),
  FOREIGN KEY (part_id) REFERENCES parts(id)
);
CREATE TABLE part_fitments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_id INT NOT NULL,
  generation_id INT NOT NULL,
  source VARCHAR(96),
  UNIQUE KEY uq_fit (part_id, generation_id),
  FOREIGN KEY (part_id) REFERENCES parts(id),
  FOREIGN KEY (generation_id) REFERENCES generations(id)
);
CREATE TABLE ebay_listings_cache (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cache_key VARCHAR(191) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  title VARCHAR(255) NOT NULL,
  price_value DECIMAL(10,2),
  price_currency VARCHAR(8),
  condition_name VARCHAR(48),
  image_url VARCHAR(512),
  seller VARCHAR(96),
  marketplace VARCHAR(16) NOT NULL,
  affiliate_url VARCHAR(1024) NOT NULL,
  fetched_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  UNIQUE KEY uq_item (cache_key, item_id),
  KEY idx_key (cache_key, expires_at)
);
