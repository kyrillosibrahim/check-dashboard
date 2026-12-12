# Check Dashboard

An Arabic-first admin dashboard for managing the Check e-commerce store: products, orders, customers, content, and analytics.

**Live Demo:** [check-dashboard-kappa.vercel.app](https://check-dashboard-kappa.vercel.app)

![Angular](https://img.shields.io/badge/Angular-21.1-DD0031?style=flat-square&logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?style=flat-square&logo=bootstrap&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7.8-B7178C?style=flat-square&logo=reactivex&logoColor=white)
![SweetAlert2](https://img.shields.io/badge/SweetAlert2-11-F27474?style=flat-square)
![jQuery](https://img.shields.io/badge/jQuery-3.7-0769AD?style=flat-square&logo=jquery&logoColor=white)

## Features

- Login with auth and admin route guards, plus an admin API key interceptor
- Product management: add, edit, list, rich text editor, image uploader with compression and paste support, price calculator, FAQ and offers editors
- Categories, brands, banners, and wholesale offers management
- Orders and invoices (list and detail views)
- Customers, customer activity, funnel, and site visits analytics
- Customer notifications and discount code sending, with a sent-notifications log
- Product reviews moderation
- Expenses, merchants, and profits tracking
- Price comparison against external websites
- Shipping and governorate pricing, storage space usage, backup service
- Site settings (logo, theme colors, social links, best sellers) consumed by the storefront
- Light/dark theme and collapsible sidebar with pinned shortcuts
- Lazy-loaded standalone routes

## Tech Stack

- Angular 21 (standalone components, lazy-loaded routes)
- TypeScript 5.9, RxJS 7.8
- Bootstrap 5.3, jQuery 3.7, SweetAlert2
- Cloudinary for image uploads
- Deployed on Vercel

## Getting Started

```bash
npm install
ng serve
```

Open `http://localhost:4200`. The dashboard expects the store backend API to be running.

## Configuration

Edit the environment file in `src/environments/`:

- `baseUrl`: URL of the backend API (default `http://localhost:3000`)
- `storefrontUrl`: URL of the storefront
- `cloudinaryCloudName` and `cloudinaryUploadPreset`: your Cloudinary details for image uploads
- `adminApiKey`: shared secret sent as the `x-admin-key` header; use your own value and do not commit it

## Project Structure

```text
src/app/
  core/       config, guards, interceptors, models, services
  features/
    auth/       login
    dashboard/  pages (products, orders, customers, settings, ...) and components
```

## Author

**Kyrillos Ibrahim** - Front-End Developer (Angular)

- GitHub: [@kyrillosibrahim](https://github.com/kyrillosibrahim)
- LinkedIn: [Kyrillos Ibrahim](https://www.linkedin.com/in/kyrillos-ibrahim-259217255/)
