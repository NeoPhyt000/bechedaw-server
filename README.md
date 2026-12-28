# Bechedaw Server

The REST API of **Bechedaw.com**, a community marketplace in Bangladesh for buying and selling pre-owned goods.

- **Live API:** https://bechedaw-server-five-rose.vercel.app/api/v1/health
- **Live site:** https://bechedaw-client-gilt.vercel.app
- **Client repository:** https://github.com/NeoPhyt000/bechedaw-client

## Purpose

The server keeps the marketplace safe. It checks the role of every user, makes sure an admin approves sellers and listings, and confirms every payment with Stripe before an order is marked as paid.

## Test accounts

| Role | Email | Password |
| --- | --- | --- |
| User (buyer) | buyer@bechedaw.com | Buyer123 |
| Seller | seller@bechedaw.com | Seller123 |
| Admin | admin@bechedaw.com | Given in the submission form |

## Key features

- Email and Google login with BetterAuth, and JWT for the API
- Three roles (admin, user, seller), read from the database on every private request, so a ban works at once
- Listings and sellers go live only after admin approval
- Stripe payments, checked on the server and by a webhook
- One payment for many products from the cart, with a separate order for each seller's product
- The database refuses a second successful payment or a second review for the same order
- Refunds, notifications, wishlist and image upload
- AI shopping assistant that answers from the real listings

## Main routes

All routes start with `/api/v1`. Login routes are under `/api/auth`.

| Route | Used for |
| --- | --- |
| `/users` | Profiles, and banning users |
| `/categories` | Categories |
| `/listings` | Search, seller listings and admin approval |
| `/sellers` | Seller applications, approval and suspension |
| `/cart`, `/wishlist` | Saved products |
| `/payments` | Checkout, Stripe callback, webhook and refunds |
| `/orders` | Purchases, sales and refund requests |
| `/reviews` | Reviews |
| `/notifications` | Notifications |
| `/stats` | Dashboard numbers |
| `/uploads` | Image upload |
| `/assistant` | AI assistant |

## Built with

| Package | Used for |
| --- | --- |
| express, typescript | The API |
| mongodb | Database |
| better-auth, @better-auth/mongo-adapter, jose | Login and JWT |
| stripe | Payments |
| @google/genai | AI assistant |
| zod | Validation |
| multer | Reading uploaded images |
| helmet, cors, express-rate-limit | Security |
| dotenv | Environment variables |

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the values. The Gmail and Pusher values can stay empty.
3. `npm run seed-categories`
4. `npm run dev`
5. Open http://localhost:5000/api/v1/health

To make a registered account an admin: `npm run make-admin -- someone@example.com`

## Folders

```
src/config/      environment variables and database connection
src/lib/         login, Stripe, Gemini and small helpers
src/middleware/  login check, role check, validation and rate limits
src/modules/     one folder for each feature: routes, controller, service, validation
src/scripts/     make an admin, add the first categories
```
