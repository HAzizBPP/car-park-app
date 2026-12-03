# Car Park Booking System (Prototype)

A full-stack prototype web application for office parking bay reservations, cancellation-triggered waitlist allocation, and booking history management.

## Technical Stack & Architecture
- **Frontend:** React (v19), Vite, Axios (`src/api.js` targeting `http://localhost:5001/api`)
- **Backend:** Node.js (ES modules), Express (`server.js` running on port `5001`)
- **Persistence:** Local JSON files (`backend/data/employees.json`, `backend/data/ledger.json`) loaded into in-memory structures at startup

## Data Structures & Key Logic
- **`employeeMap` (`Map`):** Indexes employee records by ID for average-case $O(1)$ lookup during login.
- **`activeBookings` (`Set`):** Tracks `${employeeId}_${bookingDate}` keys for average-case $O(1)$ duplicate-booking checks on `POST /api/book`.
- **`allBookings` (`Array`):** Stores booking records in memory and syncs with `ledger.bookings` on booking and cancellation writes.
- **`waitlistQueue` (`Array`):** Stores `{ employeeId, date }` entries in insertion order and promotes the earliest matching entry for a cancelled date via `.findIndex()` and `.splice()`.
- **5×5 Grid (`2D Array`):** Represents bay availability for a selected date, including Friday system reservations leaving bay `E-5` (`row 4, col 4`) open.

## API Endpoints
- `POST /api/login` — Validates employee ID and password and returns user profile details.
- `GET /api/grid?date=YYYY-MM-DD` — Builds and returns the 5×5 availability grid for the target date.
- `GET /api/bookings/:employeeId` — Returns upcoming bookings for an employee from today onward.
- `GET /api/waitlist/:employeeId` — Returns active waitlist entries for an employee.
- `POST /api/book` — Validates duplicate/space/Friday constraints, updates memory, and writes `ledger.json`.
- `POST /api/cancel` — Removes a booking, promotes the earliest matching waitlist entry for that date if present, and updates `ledger.json`.
- `POST /api/waitlist` — Adds an eligible employee to `waitlistQueue` and persists to `ledger.json`.
- `POST /api/waitlist/leave` — Removes an employee's waitlist entry for a date and persists to `ledger.json`.

## Running Locally
1. **Backend:**
   ```bash
   cd backend
   npm install
   npm start