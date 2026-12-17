# Everyday Market

A responsive ecommerce storefront built with HTML, CSS, browser JavaScript, Node.js, Express, and MySQL. It includes a searchable 12-product catalog, category filters, sorting, a persistent shopping bag, email/password authentication, a customer order history, a protected checkout, product detail pages with size/color selections and delivery estimates, and product reviews, ratings, and community questions. Products, accounts, sessions, feedback, inventory, and orders are stored in MySQL; payment processing and fulfillment are not included.

## Requirements

- Node.js 18 or newer
- MySQL 8.0 or newer

## Run locally

1. Create a database in MySQL:

   ```sql
   CREATE DATABASE everyday_market CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. If you do not already have a `.env`, copy `.env.example` to `.env`. Otherwise, add its MySQL settings to your existing `.env` without removing your other settings. Keep `.env` private; it is ignored by Git.

3. Install dependencies:

   ```sh
   npm.cmd install
   ```

4. Start the server:

   ```sh
   npm.cmd run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

On the first start, the app creates its tables and inserts the sample catalog without overwriting existing product data. Customers can create an account or sign in, then place orders and view their own order history. Passwords are stored as salted scrypt hashes. Login sessions use random, `HttpOnly`, `SameSite=Lax` cookies with a seven-day expiry, and authentication attempts are rate limited. Checkout creates a pending order and transactionally reduces stock.

For local MySQL development, `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` is enabled only for loopback hosts and is ignored when `NODE_ENV=production`. Use TLS or a trusted server public key for remote database connections.

**Demo limitation:** this is a learning project, not production authentication. Login rate limits are process-local and reset when the server restarts. Before deployment, configure HTTPS and secure cookies, use a distributed rate limiter, add schema migrations and operational backups, and integrate a payment provider.

Customers can select a product to browse its dedicated detail page, with its type, price, available sizes and colors, material, dimensions, care guidance, estimated delivery dates, shipping information, return rules, and damaged-item promise. The displayed policies and delivery dates are demo examples and should be reviewed and customized before a real store launch. Chosen size/color variants are saved in the shopping bag and validated at checkout.

Signed-in customers can leave one rating/comment per product and ask up to ten questions per product. Product feedback persists in MySQL.

## API

- `GET /api/health` — application status and storage mode (`mysql`)
- `GET /api/products?category=Home&search=lamp&sort=price-low` — list/filter products
- `GET /products/:productId` — product detail page
- `GET /api/products/:productId` — product details, variants, policies, and current stock
- `GET /api/products/:productId/feedback` — read a product's reviews, average rating, and questions
- `POST /api/products/:productId/reviews` — require sign-in; add or update a 1–5 star review (comment: 5–500 characters)
- `POST /api/products/:productId/questions` — require sign-in; ask a question (10–300 characters)
- `POST /api/auth/register` — create an account and sign in
- `POST /api/auth/login` — start an authenticated session
- `GET /api/auth/me` — read the current signed-in customer
- `POST /api/auth/logout` — end the current session
- `GET /api/orders` — list orders for the signed-in customer
- `POST /api/orders` — require sign-in, validate the cart and delivery details, and save an order

Order request example:

```json
{
  "customer": {
    "phone": "555-0100",
    "address": "123 Main Street"
  },
  "items": [{ "productId": "arc-ceramic-table-lamp", "quantity": 1 }]
}
```

Prices and available variants are always read from the server's product catalog. Shipping is $6 for orders below $75 and free at $75 or more. Order items retain their selected size and color.
