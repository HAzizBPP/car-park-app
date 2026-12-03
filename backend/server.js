import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 5001;

app.use(cors());
app.use(express.json());

// In-memory structures initialised from JSON files at startup
const employeeMap = new Map();
const activeBookings = new Set();
let allBookings = [];
let waitlistQueue = [];

/**
 * Loads employee and ledger JSON files into in-memory collections at startup
 * so lookups and availability checks avoid repeated disk reads.
 */
async function loadData() {
  try {
    const empPath = path.join(__dirname, 'data', 'employees.json');
    const empData = await fs.readFile(empPath, 'utf-8');
    JSON.parse(empData).forEach((emp) => employeeMap.set(emp.id, emp));

    const ledgerPath = path.join(__dirname, 'data', 'ledger.json');
    const ledgerData = await fs.readFile(ledgerPath, 'utf-8');
    const ledger = JSON.parse(ledgerData);

    waitlistQueue = ledger.waitlist || [];
    allBookings = ledger.bookings || [];

    // Composite key prevents an employee from holding multiple bookings on the same date
    allBookings.forEach((booking) => {
      activeBookings.add(`${booking.employeeId}_${booking.date}`);
    });

    console.log(
      `[DATA] Loaded ${employeeMap.size} employees, ${allBookings.length} bookings, and ${waitlistQueue.length} waitlist entries.`
    );
  } catch (error) {
    console.error('[ERROR] Failed to load data files:', error);
  }
}

/**
 * Authenticates an employee by ID and password and returns a profile without password.
 */
app.post('/api/login', (req, res) => {
  const { id, password } = req.body;
  if (!id || !password) {
    return res.status(400).json({ error: 'ID and Password required' });
  }

  const employee = employeeMap.get(id);
  if (!employee || employee.password !== password) {
    return res.status(401).json({ error: 'Invalid ID or password' });
  }

  const { password: _, ...userProfile } = employee;
  return res.status(200).json({ user: userProfile });
});

/**
 * Builds and returns the 5x5 parking availability grid for a given date (YYYY-MM-DD).
 */
app.get('/api/grid', (req, res) => {
  const { date } = req.query;
  const targetDate = date || new Date().toISOString().split('T')[0];

  const grid = Array(5)
    .fill()
    .map(() => Array(5).fill(null));

  // Friday restricts 24 of 25 bays to system reservations, leaving E-5 (row 4, col 4) available
  const isFriday = new Date(targetDate + 'T00:00:00').getDay() === 5;

  if (isFriday) {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (!(r === 4 && c === 4)) {
          grid[r][c] = { employeeId: 'SYS_RESERVED', row: r, col: c, date: targetDate };
        }
      }
    }
  }

  // Overlay confirmed bookings onto the grid for the requested date
  allBookings.forEach((booking) => {
    if (booking.date === targetDate) {
      grid[booking.row][booking.col] = booking;
    }
  });

  res.status(200).json({ grid });
});

/**
 * Returns upcoming bookings for a specific employee from the current date onward.
 */
app.get('/api/bookings/:employeeId', (req, res) => {
  const { employeeId } = req.params;
  const today = new Date().toISOString().split('T')[0];

  const userBookings = allBookings.filter(
    (b) => b.employeeId === employeeId && b.date >= today
  );
  res.status(200).json({ bookings: userBookings });
});

/**
 * Returns active waitlist entries for a specific employee.
 */
app.get('/api/waitlist/:employeeId', (req, res) => {
  const { employeeId } = req.params;
  const userWaitlist = waitlistQueue.filter((w) => w.employeeId === employeeId);
  res.status(200).json({ waitlist: userWaitlist });
});

/**
 * Validates and creates a parking booking for an employee on a target date,
 * updating in-memory state and persisting bookings to ledger.json.
 */
app.post('/api/book', async (req, res) => {
  const { employeeId, row, col, date } = req.body;
  const bookingDate = date || new Date().toISOString().split('T')[0];
  const bookingKey = `${employeeId}_${bookingDate}`;

  if (activeBookings.has(bookingKey)) {
    return res.status(409).json({ error: 'You already have a booking for this date.' });
  }

  const isFriday = new Date(bookingDate + 'T00:00:00').getDay() === 5;
  const spaceTaken = allBookings.some(
    (b) => b.date === bookingDate && b.row === row && b.col === col
  );

  if (
    spaceTaken ||
    (isFriday &&
      (row !== 4 || col !== 4) &&
      !allBookings.some((b) => b.date === bookingDate && b.row === row && b.col === col))
  ) {
    return res.status(400).json({ error: 'Space is already occupied on this date.' });
  }

  const newBooking = { employeeId, row, col, date: bookingDate };
  allBookings.push(newBooking);
  activeBookings.add(bookingKey);

  try {
    const ledgerPath = path.join(__dirname, 'data', 'ledger.json');
    const ledgerData = JSON.parse(await fs.readFile(ledgerPath, 'utf-8'));
    ledgerData.bookings = allBookings;
    await fs.writeFile(ledgerPath, JSON.stringify(ledgerData, null, 2));

    return res.status(200).json({ message: 'Booking confirmed' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save booking.' });
  }
});

/**
 * Cancels an existing booking and promotes the earliest queued entry for that
 * date (FIFO within the matching date) before saving changes to ledger.json.
 */
app.post('/api/cancel', async (req, res) => {
  const { employeeId, date } = req.body;
  const bookingKey = `${employeeId}_${date}`;

  const bookingIndex = allBookings.findIndex(
    (b) => b.employeeId === employeeId && b.date === date
  );
  if (bookingIndex === -1) {
    return res.status(404).json({ error: 'Booking not found.' });
  }

  const cancelledBooking = allBookings[bookingIndex];
  allBookings.splice(bookingIndex, 1);
  activeBookings.delete(bookingKey);

  // Promote the earliest queued entry for the cancelled date into the freed bay
  const queueIndex = waitlistQueue.findIndex((w) => w.date === date);
  if (queueIndex !== -1) {
    const nextInLine = waitlistQueue.splice(queueIndex, 1)[0];

    const newBooking = {
      employeeId: nextInLine.employeeId,
      row: cancelledBooking.row,
      col: cancelledBooking.col,
      date: date,
    };
    allBookings.push(newBooking);
    activeBookings.add(`${nextInLine.employeeId}_${date}`);
    console.log(
      `[QUEUE] Automatically assigned freed spot on ${date} to ${nextInLine.employeeId}.`
    );
  }

  try {
    const ledgerPath = path.join(__dirname, 'data', 'ledger.json');
    const ledgerData = JSON.parse(await fs.readFile(ledgerPath, 'utf-8'));
    ledgerData.bookings = allBookings;
    ledgerData.waitlist = waitlistQueue;
    await fs.writeFile(ledgerPath, JSON.stringify(ledgerData, null, 2));

    return res.status(200).json({ message: 'Booking cancelled successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save changes.' });
  }
});

/**
 * Adds an eligible employee to the waitlist for a date and persists ledger.json.
 */
app.post('/api/waitlist', async (req, res) => {
  const { employeeId, date } = req.body;

  if (activeBookings.has(`${employeeId}_${date}`)) {
    return res.status(409).json({ error: 'You already have a booking for this date.' });
  }

  const alreadyWaiting = waitlistQueue.some(
    (w) => w.employeeId === employeeId && w.date === date
  );
  if (alreadyWaiting) {
    return res.status(409).json({ error: 'You are already on the waitlist for this date.' });
  }

  waitlistQueue.push({ employeeId, date });

  try {
    const ledgerPath = path.join(__dirname, 'data', 'ledger.json');
    const ledgerData = JSON.parse(await fs.readFile(ledgerPath, 'utf-8'));
    ledgerData.waitlist = waitlistQueue;
    await fs.writeFile(ledgerPath, JSON.stringify(ledgerData, null, 2));
    return res.status(200).json({ message: 'Added to waitlist successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to join waitlist.' });
  }
});

/**
 * Removes an employee's waitlist entry for a given date and persists ledger.json.
 */
app.post('/api/waitlist/leave', async (req, res) => {
  const { employeeId, date } = req.body;
  waitlistQueue = waitlistQueue.filter(
    (w) => !(w.employeeId === employeeId && w.date === date)
  );

  try {
    const ledgerPath = path.join(__dirname, 'data', 'ledger.json');
    const ledgerData = JSON.parse(await fs.readFile(ledgerPath, 'utf-8'));
    ledgerData.waitlist = waitlistQueue;
    await fs.writeFile(ledgerPath, JSON.stringify(ledgerData, null, 2));
    return res.status(200).json({ message: 'Removed from waitlist.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to leave waitlist.' });
  }
});

app.listen(PORT, () => {
  console.log(`[SERVER] Running on http://localhost:${PORT}`);
  loadData();
});