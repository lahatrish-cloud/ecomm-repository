require("dotenv").config();

const {
  createHash,
  randomBytes,
  randomUUID,
  scrypt: scryptCallback,
  timingSafeEqual
} = require("crypto");
const { promisify } = require("util");
const express = require("express");
const path = require("path");
const { pool, initializeDatabase, getProducts, getProduct, closeDatabase, isoDate } = require("./database");

const app = express();
const port = Number(process.env.PORT) || 3000;
const scrypt = promisify(scryptCallback);
const loginAttempts = new Map();
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const passwordLength = 64;
const dummySalt = randomBytes(16).toString("hex");
let dummyPasswordHash = Buffer.alloc(passwordLength);

app.use(express.json({ limit: "20kb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.static(path.join(__dirname, "public")));

const starterProducts = [
  {
    name: "Arc Ceramic Table Lamp",
    category: "Home",
    price: 68,
    compareAtPrice: 84,
    description: "A sculptural ceramic base and soft linen shade bring a warm, considered glow to your favorite corner.",
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85",
    badge: "Bestseller",
    rating: 4.9,
    stock: 18,
    featured: true
  },
  {
    name: "Everyday Canvas Tote",
    category: "Accessories",
    price: 32,
    description: "Roomy, sturdy, and made to go everywhere. Cut from heavyweight recycled cotton canvas.",
    image: "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85",
    badge: "Just in",
    rating: 4.8,
    stock: 32,
    featured: true
  },
  {
    name: "Cloud Knit Throw",
    category: "Home",
    price: 96,
    compareAtPrice: 120,
    description: "A soft, breathable throw with a relaxed texture for slow mornings and cozy evenings.",
    image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85",
    badge: "Save 20%",
    rating: 5,
    stock: 12,
    featured: true
  },
  {
    name: "Ribbed Glass Tumbler Set",
    category: "Kitchen",
    price: 28,
    description: "Four everyday glasses with a gentle ribbed finish, made for water, iced coffee, and everything in between.",
    image: "https://images.unsplash.com/photo-1572119865084-43c285814d63?auto=format&fit=crop&w=900&q=85",
    badge: "",
    rating: 4.7,
    stock: 25,
    featured: true
  },
  {
    name: "Daily Ritual Hand Wash",
    category: "Body",
    price: 24,
    description: "A gentle, plant-derived cleanser with a bright botanical scent. A little everyday luxury for your sink.",
    image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=85",
    badge: "Small batch",
    rating: 4.8,
    stock: 40
  },
  {
    name: "Form Stoneware Mug",
    category: "Kitchen",
    price: 22,
    description: "A generously sized stoneware mug with a comfortable handle and a beautiful handmade feel.",
    image: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=85",
    badge: "",
    rating: 4.9,
    stock: 28
  },
  {
    name: "Sunday Market Basket",
    category: "Accessories",
    price: 54,
    description: "A handwoven catch-all basket that makes market mornings and everyday storage a little more lovely.",
    image: "https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=900&q=85",
    badge: "Handmade",
    rating: 4.8,
    stock: 15
  },
  {
    name: "Soft Landing Bath Towel",
    category: "Body",
    price: 38,
    description: "Thick, absorbent cotton with a soft washed finish. Made for the best part of your morning routine.",
    image: "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=900&q=85",
    badge: "",
    rating: 4.7,
    stock: 21
  },
  {
    name: "Soft Curve Cushion Cover",
    category: "Home",
    price: 42,
    description: "A softly textured cotton cushion cover that brings a little warmth and an easy layer to your favorite seat.",
    image: "https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?auto=format&fit=crop&w=900&q=85",
    badge: "Just in",
    rating: 4.8,
    stock: 24
  },
  {
    name: "Golden Hour Soy Candle",
    category: "Body",
    price: 30,
    description: "A slow-burning, plant-wax candle with notes of citrus peel, soft cedar, and a hint of warm amber.",
    image: "https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=900&q=85",
    badge: "A little ritual",
    rating: 4.9,
    stock: 30
  },
  {
    name: "Sunday Stoneware Serving Bowl",
    category: "Kitchen",
    price: 46,
    description: "A generous, hand-finished bowl for shared salads, slow breakfasts, and everything in between.",
    image: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?auto=format&fit=crop&w=900&q=85",
    badge: "Hand-finished",
    rating: 4.8,
    stock: 16
  },
  {
    name: "Soft Morning Cotton Robe",
    category: "Body",
    price: 88,
    description: "A breathable, relaxed cotton robe made for unhurried mornings and a softer end to the day.",
    image: "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=900&q=85",
    badge: "New favorite",
    rating: 4.9,
    stock: 14
  }
].map((product) => {
  const id = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const details = {
    "arc-ceramic-table-lamp": { type: "Table lamp", sizes: ["One size"], colors: ["Warm white", "Olive"], material: "Glazed ceramic base, linen shade", care: "Wipe the base with a soft, dry cloth. Dust the shade gently.", dimensions: "15 in H × 10 in W" },
    "everyday-canvas-tote": { type: "Everyday tote bag", sizes: ["One size"], colors: ["Natural", "Forest green", "Terracotta"], material: "Heavyweight recycled cotton canvas", care: "Spot clean with a damp cloth. Air dry.", dimensions: "15 in W × 16 in H × 4 in D" },
    "cloud-knit-throw": { type: "Knit throw blanket", sizes: ["50 × 60 in"], colors: ["Oat", "Sage", "Clay"], material: "Soft cotton blend knit", care: "Machine wash cold on a gentle cycle. Lay flat to dry.", dimensions: "50 × 60 in" },
    "ribbed-glass-tumbler-set": { type: "Glassware set · 4 pieces", sizes: ["Set of 4 · 12 oz each"], colors: ["Clear", "Amber"], material: "Ribbed borosilicate glass", care: "Dishwasher safe on the top rack.", dimensions: "3.2 in diameter × 4.5 in H each" },
    "daily-ritual-hand-wash": { type: "Botanical hand wash", sizes: ["300 ml"], colors: ["Citrus & herb"], material: "Plant-derived cleanser in a recyclable bottle", care: "For external use. Avoid contact with eyes.", dimensions: "300 ml bottle" },
    "form-stoneware-mug": { type: "Stoneware mug", sizes: ["12 oz"], colors: ["Cream", "Moss", "Speckled sand"], material: "Hand-finished stoneware", care: "Microwave and dishwasher safe.", dimensions: "12 oz capacity" },
    "sunday-market-basket": { type: "Handwoven basket", sizes: ["Medium"], colors: ["Natural"], material: "Handwoven natural seagrass", care: "Keep dry. Dust or wipe clean with a dry cloth.", dimensions: "14 in W × 11 in H" },
    "soft-landing-bath-towel": { type: "Bath towel", sizes: ["One size · 30 × 56 in"], colors: ["Ivory", "Sage", "Sand"], material: "100% cotton terry", care: "Machine wash warm with like colors. Tumble dry low.", dimensions: "30 × 56 in" },
    "soft-curve-cushion-cover": { type: "Cushion cover", sizes: ["18 × 18 in", "20 × 20 in"], colors: ["Natural", "Olive", "Rust"], material: "Textured cotton-linen blend", care: "Cold gentle wash. Air dry. Cushion insert sold separately.", dimensions: "Fits 18–20 in cushion inserts" },
    "golden-hour-soy-candle": { type: "Scented soy candle", sizes: ["8 oz"], colors: ["Amber glass"], material: "Soy wax blend with cotton wick", care: "Trim wick to ¼ in before each burn. Never leave unattended.", dimensions: "Approx. 45-hour burn time" },
    "sunday-stoneware-serving-bowl": { type: "Serving bowl", sizes: ["Large · 9 in"], colors: ["Cream", "Sea salt blue"], material: "Hand-finished stoneware", care: "Dishwasher safe. Due to the handmade glaze, each piece is unique.", dimensions: "9 in diameter × 3.5 in H" },
    "soft-morning-cotton-robe": { type: "Cotton robe", sizes: ["S/M", "L/XL"], colors: ["Natural", "Sage"], material: "Breathable waffle-weave cotton", care: "Machine wash cold. Tumble dry low.", dimensions: "Relaxed fit with adjustable waist tie" }
  }[id];
  return {
    ...product,
    _id: id,
    ...details,
    policies: {
      shipping: "Complimentary standard shipping on orders of $75 or more. Otherwise, standard shipping is $6.",
      delivery: "Estimated delivery is 3–6 business days from order placement. Dates are estimates and may vary by destination.",
      returns: "Changed your mind? Return unused items in their original condition within 30 days of delivery. Final-sale items are not eligible.",
      warranty: "If your item arrives damaged or defective, contact us within 7 days and we’ll make it right."
    }
  };
});
async function publicProducts(catalog) {
  const [ratings] = await pool.query(
    "SELECT product_id, COUNT(*) AS review_count, AVG(rating) AS average_rating FROM reviews GROUP BY product_id"
  );
  const ratingsByProduct = new Map(ratings.map((entry) => [entry.product_id, entry]));
  return catalog.map((product) => {
    const rating = ratingsByProduct.get(product._id);
    return rating
      ? { ...product, rating: Number(Number(rating.average_rating).toFixed(1)), reviewCount: Number(rating.review_count) }
      : { ...product, reviewCount: 0 };
  });
}

app.get("/products/:productId", async (req, res, next) => {
  try {
    if (!await getProduct(req.params.productId)) {
    return res.status(404).send("That product could not be found.");
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
  } catch (error) {
    next(error);
  }
});

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function parseCookies(header = "") {
  return Object.fromEntries(
    header.split(";").map((part) => {
      const separator = part.indexOf("=");
      if (separator < 0) return ["", ""];
      return [
        part.slice(0, separator).trim(),
        part.slice(separator + 1).trim()
      ];
    }).filter(([name]) => name)
  );
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `em_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetime / 1000}${secure}`
  );
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `em_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

async function createSession(userId, req, res) {
  const previousToken = parseCookies(req.headers.cookie).em_session;
  if (previousToken) await pool.execute("DELETE FROM sessions WHERE token_hash = ?", [hashToken(previousToken)]);
  const token = randomBytes(32).toString("base64url");
  await pool.execute("DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3)");
  await pool.execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [hashToken(token), userId, new Date(Date.now() + sessionLifetime)]
  );
  setSessionCookie(res, token);
}

async function getUserFromSession(req) {
  const token = parseCookies(req.headers.cookie).em_session;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const [rows] = await pool.execute(
    `SELECT users.id, users.name, users.email
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > UTC_TIMESTAMP(3)`,
    [tokenHash]
  );
  return rows[0] || null;
}

function rateLimitAuthentication(req, res, next) {
  const now = Date.now();
  for (const [address, attempts] of loginAttempts) {
    if (attempts.resetAt <= now) loginAttempts.delete(address);
  }
  const address = req.socket.remoteAddress || "unknown";
  const previous = loginAttempts.get(address);
  const attempts = previous && previous.resetAt > now
    ? previous
    : { count: 0, resetAt: now + 15 * 60 * 1000 };

  if (attempts.count >= 10) {
    return res.status(429).json({ message: "Too many attempts. Please wait 15 minutes and try again." });
  }

  attempts.count += 1;
  loginAttempts.set(address, attempts);
  next();
}

app.use(async (req, res, next) => {
  try {
    req.user = await getUserFromSession(req);
    next();
  } catch (error) {
    next(error);
  }
});

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

app.post("/api/auth/register", rateLimitAuthentication, async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 80 ||
      email.length > 254 ||
      !isValidEmail(email.trim()) ||
      Array.from(password).length < 8 ||
      Array.from(password).length > 128
    ) {
      return res.status(400).json({
        message: "Enter your name, a valid email, and a password between 8 and 128 characters."
      });
    }

    const normalizedEmail = normalizeEmail(email);
    const salt = randomBytes(16).toString("hex");
    const passwordHash = await scrypt(password, salt, passwordLength);
    const user = {
      id: randomUUID(),
      name: name.trim(),
      email: normalizedEmail,
      salt,
      passwordHash
    };

    try {
      await pool.execute(
        "INSERT INTO users (id, name, email, salt, password_hash) VALUES (?, ?, ?, ?, ?)",
        [user.id, user.name, user.email, user.salt, passwordHash.toString("hex")]
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: "An account with that email already exists. Please sign in." });
      }
      throw error;
    }

    await createSession(user.id, req, res);
    loginAttempts.delete(req.socket.remoteAddress || "unknown");
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", rateLimitAuthentication, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || email.length > 254) {
      return res.status(400).json({ message: "Enter a valid email and password." });
    }

    const [rows] = await pool.execute(
      "SELECT id, name, email, salt, password_hash FROM users WHERE email = ?",
      [normalizeEmail(email)]
    );
    const user = rows[0] || null;
    const salt = user ? user.salt : dummySalt;
    const expectedHash = user ? Buffer.from(user.password_hash, "hex") : dummyPasswordHash;
    const suppliedHash = await scrypt(password, salt, passwordLength);
    if (!user || !timingSafeEqual(suppliedHash, expectedHash)) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    await createSession(user.id, req, res);
    loginAttempts.delete(req.socket.remoteAddress || "unknown");
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});

app.post("/api/auth/logout", async (req, res, next) => {
  const token = parseCookies(req.headers.cookie).em_session;
  try {
    if (token) await pool.execute("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
  } catch (error) {
    return next(error);
  }
  clearSessionCookie(res);
  res.json({ message: "You are signed out." });
});

app.get("/api/products", async (req, res, next) => {
  try {
    const { category, search, sort } = req.query;
    const searchTerm = typeof search === "string" ? search.trim().toLowerCase() : "";
    const catalog = await getProducts();
    const matchingProducts = catalog
      .filter((product) => !category || category === "All" || product.category === category)
      .filter((product) => !searchTerm || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(searchTerm))
      .sort((first, second) => {
        switch (sort) {
          case "price-low":
            return first.price - second.price;
          case "price-high":
            return second.price - first.price;
          case "rating":
            return second.rating - first.rating;
          default:
            return Number(second.featured) - Number(first.featured);
        }
      });

    res.json({ products: await publicProducts(matchingProducts) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/products/:productId", async (req, res, next) => {
  try {
    const product = await getProduct(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: "That product could not be found." });
    }
    res.json({ product: (await publicProducts([product]))[0] });
  } catch (error) {
    next(error);
  }
});

app.get("/api/products/:productId/feedback", async (req, res, next) => {
  try {
    const product = await getProduct(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: "That product could not be found." });
    }
    const [[rating]] = await pool.execute(
      "SELECT COUNT(*) AS review_count, AVG(rating) AS average_rating FROM reviews WHERE product_id = ?",
      [product._id]
    );
    const [reviewRows] = await pool.execute(
      "SELECT id, name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC",
      [product._id]
    );
    const [questionRows] = await pool.execute(
      "SELECT id, name, question, created_at FROM questions WHERE product_id = ? ORDER BY created_at DESC",
      [product._id]
    );
    res.json({
      product: { id: product._id, name: product.name },
      averageRating: Number(rating.review_count) ? Number(Number(rating.average_rating).toFixed(1)) : null,
      reviewCount: Number(rating.review_count),
      reviews: reviewRows.map((review) => ({
        id: review.id,
        name: review.name,
        rating: review.rating,
        comment: review.comment,
        createdAt: isoDate(review.created_at)
      })),
      questions: questionRows.map((question) => ({
        id: question.id,
        name: question.name,
        question: question.question,
        createdAt: isoDate(question.created_at)
      }))
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/products/:productId/reviews", async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Sign in to leave a review." });
    }
    const product = await getProduct(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: "That product could not be found." });
    }

    const { rating, comment } = req.body || {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Choose a rating from 1 to 5 stars." });
    }
    if (typeof comment !== "string" || comment.trim().length < 5 || comment.trim().length > 500) {
      return res.status(400).json({ message: "Your comment must be between 5 and 500 characters." });
    }

    const [existingReviews] = await pool.execute(
      "SELECT id FROM reviews WHERE product_id = ? AND user_id = ?",
      [product._id, req.user.id]
    );
    const existingReview = existingReviews[0] || null;
    const review = {
      id: existingReview ? existingReview.id : randomUUID(),
      name: req.user.name,
      rating,
      comment: comment.trim(),
      createdAt: new Date()
    };
    await pool.execute(
      `INSERT INTO reviews (id, product_id, user_id, name, rating, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), rating = VALUES(rating),
         comment = VALUES(comment), created_at = VALUES(created_at)`,
      [review.id, product._id, req.user.id, review.name, review.rating, review.comment, review.createdAt]
    );
    const publicReview = { ...review, createdAt: review.createdAt.toISOString() };
    res.status(existingReview ? 200 : 201).json({
      message: existingReview ? "Your review has been updated." : "Thank you for sharing your review.",
      review: publicReview
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/products/:productId/questions", async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Sign in to ask a product question." });
    }
    const product = await getProduct(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: "That product could not be found." });
    }

    const { question } = req.body || {};
    if (typeof question !== "string" || question.trim().length < 10 || question.trim().length > 300) {
      return res.status(400).json({ message: "Your question must be between 10 and 300 characters." });
    }

    const [[questionCount]] = await pool.execute(
      "SELECT COUNT(*) AS count FROM questions WHERE product_id = ? AND user_id = ?",
      [product._id, req.user.id]
    );
    if (Number(questionCount.count) >= 10) {
      return res.status(429).json({ message: "You’ve reached the question limit for this product." });
    }
    const newQuestion = {
      id: randomUUID(),
      name: req.user.name,
      question: question.trim(),
      createdAt: new Date()
    };
    await pool.execute(
      "INSERT INTO questions (id, product_id, user_id, name, question, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [newQuestion.id, product._id, req.user.id, newQuestion.name, newQuestion.question, newQuestion.createdAt]
    );
    const publicQuestion = { ...newQuestion, createdAt: newQuestion.createdAt.toISOString() };
    res.status(201).json({
      message: "Your question has been shared with the community.",
      question: publicQuestion
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/orders", async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Sign in to see your order history." });
    }
    const [orderRows] = await pool.execute(
      `SELECT id, customer_name, customer_email, customer_phone, customer_address,
              subtotal, shipping, total, status, created_at
       FROM orders WHERE user_id = ? ORDER BY created_at ASC`,
      [req.user.id]
    );
    const [itemRows] = orderRows.length
      ? await pool.query(
        `SELECT order_id, product_id, name, image, price, quantity, size, color
         FROM order_items WHERE order_id IN (?) ORDER BY id`,
        [orderRows.map((order) => order.id)]
      )
      : [[]];
    const itemsByOrder = new Map();
    for (const item of itemRows) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push({
        product: item.product_id,
        name: item.name,
        image: item.image,
        price: Number(item.price),
        quantity: item.quantity,
        size: item.size,
        color: item.color
      });
    }
    const userOrders = orderRows.map((order) => ({
      id: order.id,
      customer: {
        name: order.customer_name,
        email: order.customer_email,
        phone: order.customer_phone,
        address: order.customer_address
      },
      items: itemsByOrder.get(order.id) || [],
      subtotal: Number(order.subtotal),
      shipping: Number(order.shipping),
      total: Number(order.total),
      status: order.status,
      createdAt: isoDate(order.created_at)
    }));
    res.json({ orders: userOrders });
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders", async (req, res, next) => {
  let connection;
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Please sign in before placing your order." });
    }
    const { customer, items } = req.body || {};
    const customerIsValid =
      customer &&
      typeof customer.phone === "string" &&
      customer.phone.trim().length > 0 &&
      typeof customer.address === "string" &&
      customer.address.trim().length > 0;

    if (!customerIsValid) {
      return res.status(400).json({ message: "Please enter valid contact and delivery details." });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return res.status(400).json({ message: "Your cart is empty or contains too many items." });
    }

    const catalog = await getProducts();
    const catalogById = new Map(catalog.map((product) => [product._id, product]));
    const quantities = new Map();
    const productQuantities = new Map();
    for (const item of items) {
      const id = typeof item?.productId === "string" ? item.productId : "";
      const quantity = Number(item?.quantity);
      if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return res.status(400).json({ message: "One or more cart items are invalid." });
      }
      const product = catalogById.get(id);
      if (!product) {
        return res.status(400).json({ message: "One or more products are no longer available." });
      }
      const size = typeof item.size === "string" ? item.size : product.sizes[0];
      const color = typeof item.color === "string" ? item.color : product.colors[0];
      if (!product.sizes.includes(size) || !product.colors.includes(color)) {
        return res.status(400).json({ message: `${product.name} has an unavailable size or color.` });
      }
      const key = JSON.stringify([id, size, color]);
      const totalQuantity = (quantities.get(key)?.quantity || 0) + quantity;
      if (totalQuantity > 99) {
        return res.status(400).json({ message: "One or more cart items exceed the quantity limit." });
      }
      quantities.set(key, { productId: id, size, color, quantity: totalQuantity });
      productQuantities.set(id, (productQuantities.get(id) || 0) + quantity);
    }

    const orderItems = [];
    for (const { productId, size, color, quantity } of quantities.values()) {
      const product = catalogById.get(productId);
      orderItems.push({
        product: product._id,
        name: product.name,
        image: product.image,
        price: product.price,
        quantity,
        size,
        color
      });
    }

    const subtotal = Number(
      orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
    );
    const shipping = subtotal >= 75 ? 0 : 6;
    const order = {
      id: randomUUID(),
      customer: {
        name: req.user.name,
        email: req.user.email,
        phone: customer.phone.trim(),
        address: customer.address.trim()
      },
      items: orderItems,
      subtotal,
      shipping,
      total: Number((subtotal + shipping).toFixed(2)),
      status: "pending",
      createdAt: new Date(),
      userId: req.user.id
    };

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const lockedStock = new Map();
    for (const productId of [...productQuantities.keys()].sort()) {
      const [rows] = await connection.execute(
        "SELECT stock FROM products WHERE id = ? FOR UPDATE",
        [productId]
      );
      if (!rows.length) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({ message: "One or more products are no longer available." });
      }
      lockedStock.set(productId, rows[0].stock);
    }
    for (const [productId, quantity] of productQuantities) {
      if (quantity > lockedStock.get(productId)) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({ message: `${catalogById.get(productId).name} does not have enough stock.` });
      }
    }
    await connection.execute(
      `INSERT INTO orders
        (id, user_id, customer_name, customer_email, customer_phone, customer_address,
         subtotal, shipping, total, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        order.userId,
        order.customer.name,
        order.customer.email,
        order.customer.phone,
        order.customer.address,
        order.subtotal,
        order.shipping,
        order.total,
        order.status,
        order.createdAt
      ]
    );
    for (const item of orderItems) {
      await connection.execute(
        `INSERT INTO order_items
          (order_id, product_id, name, image, price, quantity, size, color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [order.id, item.product, item.name, item.image, item.price, item.quantity, item.size, item.color]
      );
    }
    for (const [productId, quantity] of productQuantities) {
      await connection.execute(
        "UPDATE products SET stock = stock - ? WHERE id = ?",
        [quantity, productId]
      );
    }
    await connection.commit();
    connection.release();
    connection = null;

    res.status(201).json({
      message: "Your order has been placed.",
      order: { id: order.id, total: order.total, status: order.status }
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Could not roll back checkout transaction:", rollbackError);
      } finally {
        connection.release();
      }
    }
    next(error);
  }
});

app.get("/api/health", async (req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", storage: "mysql" });
  } catch (error) {
    next(error);
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({ message: "API endpoint not found." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(error);
  res.status(error.status || 500).json({
    message: error.status ? error.message : "Something went wrong. Please try again."
  });
});

async function start() {
  dummyPasswordHash = await scrypt("invalid-password-placeholder", dummySalt, passwordLength);
  await initializeDatabase(starterProducts);
  app.listen(port, () => {
    console.log(`Everyday Market is running at http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Could not start the store:", error);
  closeDatabase().catch((closeError) => console.error("Could not close the database pool:", closeError));
  process.exitCode = 1;
});
