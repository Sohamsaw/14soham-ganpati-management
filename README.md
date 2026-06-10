# Ganpati Workshop Manager

A small React app for managing Ganpati workshop bookings with:

- Idol photo upload and preview
- Customer name, phone, address, size, and type
- Automatic serial tag numbers, with manual edit option
- Booking date
- Selectable add-ons: Dhoti, Fetha, and Jwellary at Rs. 500 each
- Pat tracking: given by customer or not given
- Payment mode, total amount, advance paid, notes, and hidden balance tracking
- Professional PDF receipt generation branded as MAHESH MURTI SHALA
- WhatsApp receipt handoff: downloads the PDF and opens WhatsApp directly for the customer's phone number
- Searchable booking register with edit actions
- Search by customer name or tag number
- IndexedDB storage designed for up to 500 Ganpati order records
- Protected delete flow with a confirmation popup
- Browser IndexedDB persistence

## Run

```bash
node server.mjs
```

Open:

```text
http://127.0.0.1:4173
```

The app uses browser-loaded React scripts, so no install step is required.
