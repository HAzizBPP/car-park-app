import React, { useState, useEffect } from 'react';
import api from './api';

function App() {
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [grid, setGrid] = useState([]);
  const [bookingMessage, setBookingMessage] = useState('');
  
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [myBookings, setMyBookings] = useState([]);

  const rowLetters = ['A', 'B', 'C', 'D', 'E'];
  const formatBayName = (row, col) => `${rowLetters[row]}-${col + 1}`;

  // Automatically check if the selected date is a Friday for easy testing
  const isFriday = new Date(selectedDate + 'T00:00:00').getDay() === 5;

  // Check if every single space in the 5x5 grid is occupied
  const isGridFull = grid.length > 0 && grid.every(row => row.every(cell => cell !== null));

  // The car park is full if all 25 spaces are booked OR if it's a Friday
  const isCarParkFull = isGridFull || isFriday;

  // Render Friday as completely full visually for demonstration purposes
  const displayGrid = isFriday 
    ? Array(5).fill().map(() => Array(5).fill({ employeeId: 'FULL' }))
    : grid;

  useEffect(() => {
    if (user) {
      const fetchGrid = async () => {
        try {
          const response = await api.get(`/grid?date=${selectedDate}`);
          setGrid(response.data.grid);
        } catch (err) {
          console.error('Failed to fetch grid:', err);
        }
      };
      fetchGrid();
    }
  }, [user, selectedDate]);

  const fetchMyBookings = async () => {
    if (user) {
      try {
        const response = await api.get(`/bookings/${user.id}`);
        setMyBookings(response.data.bookings);
      } catch (err) {
        console.error('Failed to fetch bookings:', err);
      }
    }
  };

  useEffect(() => {
    fetchMyBookings();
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

  const handleBookSpace = async (row, col) => {
    if (displayGrid[row] && displayGrid[row][col] !== null) return; 
    
    try {
      const response = await api.post('/book', { 
        employeeId: user.id, 
        row, 
        col,
        date: selectedDate
      });
      
      setGrid(response.data.grid);
      setBookingMessage(`Booking confirmed for bay ${formatBayName(row, col)}!`);
      setError('');
      fetchMyBookings();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to book space.');
      setBookingMessage('');
    }
  };

  const handleCancelBooking = async (date) => {
    try {
      await api.post('/cancel', {
        employeeId: user.id,
        date: date
      });

      setBookingMessage('Booking cancelled successfully.');
      setError('');
      
      const gridResponse = await api.get(`/grid?date=${selectedDate}`);
      setGrid(gridResponse.data.grid);
      fetchMyBookings();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to cancel booking.');
      setBookingMessage('');
    }
  };

  const handleJoinWaitlist = async () => {
    try {
      const response = await api.post('/waitlist', {
        employeeId: user.id,
        date: selectedDate
      });

      setBookingMessage(response.data.message || 'Joined waitlist successfully!');
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join waitlist.');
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
          <button type="submit" style={{ padding: '10px 15px', background: '#00539f', color: '#fff', border: 'none', cursor: 'pointer' }}>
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
            
            {isCarParkFull && (
              <div style={{ marginBottom: '15px', padding: '12px', backgroundColor: '#fff3cd', border: '1px solid #ffeeba', borderRadius: '4px' }}>
                <p style={{ margin: '0 0 10px 0', color: '#856404', fontWeight: 'bold' }}>
                  Car Park is Full for {selectedDate}!
                </p>
                <button 
                  onClick={handleJoinWaitlist}
                  style={{ padding: '8px 12px', backgroundColor: '#ffc107', color: '#212529', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  Join Waitlist (Queue)
                </button>
              </div>
            )}

            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(5, 60px)', 
              gap: '10px', 
              marginTop: '15px' 
            }}>
              {displayGrid.map((row, rowIndex) => 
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
                      cursor: cell ? 'not-allowed' : 'pointer'
                    }}
                    title={cell ? `Occupied` : `Book bay ${formatBayName(rowIndex, colIndex)}`}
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
                    <strong>Date:</strong> {b.date} <br/>
                    <strong>Bay:</strong> {formatBayName(b.row, b.col)} <br/>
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
          </div>

        </div>
      )}
    </div>
  );
}

export default App;