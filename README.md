# Feira.Casa Marketplace

Open-source marketplace platform built for local fairs and small merchants in
Brazil: storefronts, catalog, orders, point of sale, payments, logistics and
seller payouts in a single TypeScript codebase.

## Stack

- Next.js + TypeScript + Tailwind CSS
- Supabase / PostgreSQL
- Mercado Pago payments
- Docker deployment

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in your own Supabase and payment keys
npm run dev
```

## Database

Schema and migrations live in `supabase/` and the numbered SQL files at the
repository root. Seeds in this public copy contain demo data only.

## Contributing

Issues and pull requests are welcome. Please do not commit real credentials,
customer data, or production dumps.

## License

MIT. See [LICENSE](LICENSE).
