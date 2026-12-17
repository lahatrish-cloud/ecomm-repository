const mysql = require("mysql2/promise");

const host = process.env.DB_HOST || "localhost";
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true" &&
  ["localhost", "127.0.0.1", "::1"].includes(host.toLowerCase()) &&
  process.env.NODE_ENV !== "production";

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "everyday_market",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: "Z",
  allowPublicKeyRetrieval
});

function parseJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

function productFromRow(row) {
  return {
    _id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price),
    description: row.description,
    image: row.image,
    badge: row.badge,
    rating: Number(row.rating),
    stock: row.stock,
    featured: Boolean(row.featured),
    type: row.type,
    sizes: parseJson(row.sizes),
    colors: parseJson(row.colors),
    material: row.material,
    care: row.care,
    dimensions: row.dimensions,
    policies: parseJson(row.policies)
  };
}

function isoDate(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function initializeDatabase(starterProducts) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(100) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      compare_at_price DECIMAL(10, 2) NULL,
      description TEXT NOT NULL,
      image VARCHAR(2048) NOT NULL,
      badge VARCHAR(100) NOT NULL DEFAULT '',
      rating DECIMAL(3, 1) NOT NULL DEFAULT 0,
      stock INT UNSIGNED NOT NULL DEFAULT 0,
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      type VARCHAR(255) NOT NULL,
      sizes JSON NOT NULL,
      colors JSON NOT NULL,
      material TEXT NOT NULL,
      care TEXT NOT NULL,
      dimensions VARCHAR(500) NOT NULL,
      policies JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id CHAR(36) PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      salt CHAR(32) NOT NULL,
      password_hash CHAR(128) NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      INDEX sessions_user_id_idx (user_id),
      INDEX sessions_expires_at_idx (expires_at),
      CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id CHAR(36) PRIMARY KEY,
      product_id VARCHAR(100) NOT NULL,
      user_id CHAR(36) NOT NULL,
      name VARCHAR(80) NOT NULL,
      rating TINYINT UNSIGNED NOT NULL,
      comment VARCHAR(500) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      UNIQUE KEY reviews_product_user_unique (product_id, user_id),
      INDEX reviews_product_date_idx (product_id, created_at),
      CONSTRAINT reviews_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      CONSTRAINT reviews_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS questions (
      id CHAR(36) PRIMARY KEY,
      product_id VARCHAR(100) NOT NULL,
      user_id CHAR(36) NOT NULL,
      name VARCHAR(80) NOT NULL,
      question VARCHAR(300) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX questions_product_date_idx (product_id, created_at),
      INDEX questions_product_user_idx (product_id, user_id),
      CONSTRAINT questions_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      CONSTRAINT questions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id CHAR(36) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      customer_name VARCHAR(80) NOT NULL,
      customer_email VARCHAR(254) NOT NULL,
      customer_phone VARCHAR(100) NOT NULL,
      customer_address TEXT NOT NULL,
      subtotal DECIMAL(10, 2) NOT NULL,
      shipping DECIMAL(10, 2) NOT NULL,
      total DECIMAL(10, 2) NOT NULL,
      status VARCHAR(30) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX orders_user_date_idx (user_id, created_at),
      CONSTRAINT orders_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS order_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      order_id CHAR(36) NOT NULL,
      product_id VARCHAR(100) NOT NULL,
      name VARCHAR(255) NOT NULL,
      image VARCHAR(2048) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      quantity INT UNSIGNED NOT NULL,
      size VARCHAR(100) NOT NULL,
      color VARCHAR(100) NOT NULL,
      INDEX order_items_order_idx (order_id),
      CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      CONSTRAINT order_items_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  for (const product of starterProducts) {
    await pool.execute(
      `INSERT IGNORE INTO products
        (id, name, category, price, compare_at_price, description, image, badge, rating, stock, featured,
         type, sizes, colors, material, care, dimensions, policies)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        product._id,
        product.name,
        product.category,
        product.price,
        product.compareAtPrice || null,
        product.description,
        product.image,
        product.badge,
        product.rating,
        product.stock,
        Boolean(product.featured),
        product.type,
        JSON.stringify(product.sizes),
        JSON.stringify(product.colors),
        product.material,
        product.care,
        product.dimensions,
        JSON.stringify(product.policies)
      ]
    );
  }
}

async function getProducts() {
  const [rows] = await pool.query("SELECT * FROM products");
  return rows.map(productFromRow);
}

async function getProduct(productId) {
  const [rows] = await pool.execute("SELECT * FROM products WHERE id = ?", [productId]);
  return rows.length ? productFromRow(rows[0]) : null;
}

async function closeDatabase() {
  await pool.end();
}

module.exports = { pool, initializeDatabase, getProducts, getProduct, closeDatabase, isoDate };
