import React, { useState, useEffect } from 'react';
import api from './api';

/**
 * Formats today's local calendar date as YYYY-MM-DD for date-picker defaults.
 */
const getLocalDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

function App() {
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [grid, setGrid] = useState([]);
  const [bookingMessage, setBookingMessage] = useState('');

  const [selectedDate, setSelectedDate] = useState(getLocalDate());
  const [myBookings, setMyBookings] = useState([]);
  const [myWaitlist, setMyWaitlist] = useState([]);

  const rowLetters = ['A', 'B', 'C', 'D', 'E'];
  const formatBayName = (row, col) => `${rowLetters[row]}-${col + 1}`;

  // Show waitlist option only when every cell in the 5x5 grid is non-null
  const isGridFull =
    grid.length > 0 && grid.every((row) => row.every((cell) => cell !== null));

  const hasBookingForDate = myBookings.some((b) => b.date === selectedDate);
  const isOnWaitlistForDate = myWaitlist.some((w) => w.date === selectedDate);

  /**
   * Fetches the 5x5 parking grid for the currently selected date.
   */
  const fetchGrid = async () => {
    if (user) {
      try {
        const response = await api.get(`/grid?date=${selectedDate}`);
        setGrid(response.data.grid);
      } catch (err) {
        console.error('Failed to fetch grid:', err);
      }
    }
  };

  /**
   * Refreshes the logged-in employee's upcoming bookings and waitlist entries.
   */
  const fetchUserData = async () => {
    if (user) {
      try {
        const bookingsRes = await api.get(`/bookings/${user.id}`);
        setMyBookings(bookingsRes.data.bookings);

        const waitlistRes = await api.get(`/waitlist/${user.id}`);
        setMyWaitlist(waitlistRes.data.waitlist);
      } catch (err) {
        console.error('Failed to fetch user data:', err);
      }
    }
  };

  // Re-sync grid and user lists whenever login state or selected date changes
  useEffect(() => {
    fetchGrid();
    fetchUserData();
  }, [user, selectedDate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const response = await api.post('/login', { id: employeeId, password });
      setUser(response.data.user || response.data.employee || response.data);
      setError('');
    } catch (err) {
      setError('Invalid Employee ID or password. Please try again.');
    }
  };

  /**
   * Submits a booking for an unoccupied bay on selectedDate and refreshes state.
   */
  const handleBookSpace = async (row, col) => {
    if (grid[row] && grid[row][col] !== null) return;

    try {
      await api.post('/book', {
        employeeId: user.id,
        row,
        col,
        date: selectedDate,
      });

      setBookingMessage(`Booking confirmed for bay ${formatBayName(row, col)}!`);
      setError('');
      fetchGrid();
      fetchUserData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to book space.');
      setBookingMessage('');
    }
  };

  const handleCancelBooking = async (date) => {
    try {
      await api.post('/cancel', {
        employeeId: user.id,
        date: date,
      });

      setBookingMessage('Booking cancelled successfully.');
      setError('');
      fetchGrid();
      fetchUserData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to cancel booking.');
      setBookingMessage('');
    }
  };

  const handleJoinWaitlist = async () => {
    try {
      const response = await api.post('/waitlist', {
        employeeId: user.id,
        date: selectedDate,
      });

      setBookingMessage(response.data.message || 'Joined waitlist successfully!');
      setError('');
      fetchUserData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join waitlist.');
      setBookingMessage('');
    }
  };

  const handleLeaveWaitlist = async (date) => {
    try {
      await api.post('/waitlist/leave', {
        employeeId: user.id,
        date: date,
      });

      setBookingMessage('Removed from waitlist.');
      setError('');
      fetchUserData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to leave waitlist.');
      setBookingMessage('');
    }
  };

  return (
    <div style={{ padding: '40px', fontFamily: 'Arial, sans-serif', maxWidth: '800px', margin: '0 auto' }}>
      <h2>Lloyds Car Park Portal</h2>

      {!user ? (
        <form onSubmit={handleLogin} style={{ maxWidth: '400px' }}>
          <div style={{ marginBottom: '15px' }}>
            <label>Employee ID</label><br />
            <input
              type="text"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              style={{ width: '100%', padding: '8px', marginTop: '5px' }}
              required
            />
          </div>
          <div style={{ marginBottom: '15px' }}>
            <label>Password</label><br />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ width: '100%', padding: '8px', marginTop: '5px' }}
              required
            />
          </div>
          <button
            type="submit"
            style={{ padding: '10px 15px', background: '#00539f', color: '#fff', border: 'none', cursor: 'pointer' }}
          >
            Login
          </button>
          {error && <p style={{ color: 'red', marginTop: '10px' }}>{error}</p>}
        </form>
      ) : (
        <div style={{ display: 'flex', gap: '50px', flexWrap: 'wrap' }}>
          <div style={{ flex: '1', minWidth: '300px' }}>
            <h3>Welcome, {user.name}</h3>
            <p><strong>Department:</strong> {user.department} | <strong>Vehicle Reg:</strong> {user.vehicleReg}</p>

            <h4 style={{ marginTop: '30px' }}>Select Date</h4>
            <input
              type="date"
              value={selectedDate}
              min={getLocalDate()}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setBookingMessage('');
                setError('');
              }}
              style={{ padding: '8px', marginBottom: '15px', border: '1px solid #ccc', borderRadius: '4px' }}
            />

            <h4>Live Parking Availability</h4>

            {bookingMessage && <p style={{ color: 'green', fontWeight: 'bold' }}>{bookingMessage}</p>}
            {error && <p style={{ color: 'red', fontWeight: 'bold' }}>{error}</p>}

            {isGridFull && (
              <div style={{ marginBottom: '15px', padding: '12px', backgroundColor: '#fff3cd', border: '1px solid #ffeeba', borderRadius: '4px' }}>
                <p style={{ margin: '0 0 10px 0', color: '#856404', fontWeight: 'bold' }}>
                  Car Park is Full for {selectedDate}!
                </p>
                {hasBookingForDate ? (
                  <p style={{ margin: 0, color: '#155724', fontWeight: 'bold' }}>
                    You have a confirmed booking for this date.
                  </p>
                ) : isOnWaitlistForDate ? (
                  <p style={{ margin: 0, color: '#0c5460', fontWeight: 'bold' }}>
                    You are currently queued on the waitlist for this date.
                  </p>
                ) : (
                  <button
                    onClick={handleJoinWaitlist}
                    style={{ padding: '8px 12px', backgroundColor: '#ffc107', color: '#212529', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Join Waitlist (Queue)
                  </button>
                )}
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, 60px)',
                gap: '10px',
                marginTop: '15px',
              }}
            >
              {grid.map((row, rowIndex) =>
                row.map((cell, colIndex) => (
                  <div
                    key={`${rowIndex}-${colIndex}`}
                    onClick={() => handleBookSpace(rowIndex, colIndex)}
                    style={{
                      width: '60px',
                      height: '60px',
                      backgroundColor: cell ? '#d9534f' : '#5cb85c',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      fontWeight: 'bold',
                      fontSize: '14px',
                      borderRadius: '4px',
                      cursor: cell ? 'not-allowed' : 'pointer',
                    }}
                    title={cell ? 'Occupied' : `Book bay ${formatBayName(rowIndex, colIndex)}`}
                  >
                    {cell ? 'X' : formatBayName(rowIndex, colIndex)}
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ flex: '1', minWidth: '250px', padding: '20px', background: '#f9f9f9', borderRadius: '8px', height: 'fit-content' }}>
            <h3 style={{ marginTop: 0 }}>My Bookings</h3>
            {myBookings.length === 0 ? (
              <p>No upcoming bookings.</p>
            ) : (
              <ul style={{ listStyleType: 'none', padding: 0 }}>
                {myBookings.map((b, index) => (
                  <li key={index} style={{ marginBottom: '10px', padding: '10px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px' }}>
                    <strong>Date:</strong> {b.date} <br />
                    <strong>Bay:</strong> {formatBayName(b.row, b.col)} <br />
                    <button
                      onClick={() => handleCancelBooking(b.date)}
                      style={{ marginTop: '8px', padding: '5px 10px', backgroundColor: '#d9534f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                    >
                      Cancel Booking
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h3 style={{ marginTop: '20px' }}>My Waitlists</h3>
            {myWaitlist.length === 0 ? (
              <p style={{ fontSize: '14px', color: '#666' }}>Not queued for any dates.</p>
            ) : (
              <ul style={{ listStyleType: 'none', padding: 0 }}>
                {myWaitlist.map((w, index) => (
                  <li key={index} style={{ marginBottom: '10px', padding: '10px', background: '#fff', border: '1px solid #ffeeba', borderRadius: '4px' }}>
                    <strong>Date:</strong> {w.date} <br />
                    <button
                      onClick={() => handleLeaveWaitlist(w.date)}
                      style={{ marginTop: '8px', padding: '5px 10px', backgroundColor: '#6c757d', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                    >
                      Leave Waitlist
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;