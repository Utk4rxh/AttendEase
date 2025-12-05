const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const nodemailer = require('nodemailer');

const app = express();
const PORT = 5000;

// -------------------- MIDDLEWARES --------------------
app.use(cors());
app.use(bodyParser.json());

// Cache control headers
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

app.use(express.static(path.join(__dirname, 'frontend')));


const db = new sqlite3.Database(path.join(__dirname, 'attendance.db'), (err) => {
  if (err) console.error('❌ DB Error:', err.message);
  else console.log('✅ Connected to SQLite database');
});

db.serialize(() => {
  console.log('🔄 Dropping old tables for fresh schema...');
  db.run('DROP TABLE IF EXISTS attendance');
  db.run('DROP TABLE IF EXISTS students');
  db.run('DROP TABLE IF EXISTS departments');
  db.run('DROP TABLE IF EXISTS settings');
  
  db.run(`CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentid TEXT UNIQUE,
    name TEXT,
    department TEXT,
    section TEXT,
    classname TEXT,
    email TEXT,
    parentemail TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    code TEXT UNIQUE,
    head TEXT,
    sections TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    attendancethreshold INTEGER DEFAULT 75
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentid TEXT,
    date TEXT,
    status TEXT
  )`);

  db.run(`INSERT OR IGNORE INTO settings (id, attendancethreshold) VALUES (1, 75)`);
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    
    const DEMO_EMAIL = 'ashut1122p@gmail.com';
    const DEMO_PASSWORD = 'password123';

    if (email === DEMO_EMAIL && password === DEMO_PASSWORD) {
        res.json({ success: true, token: 'fake-jwt-token', user: { email: email, role: 'admin' } });
    } else {
        res.status(401).json({ error: 'Invalid credentials or user not found.' });
    }
});

// -------------------- STUDENTS --------------------
app.get('/api/students', (req, res) => {
  db.all('SELECT * FROM students', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/students", (req, res) => {
    const { studentid, name, department, section, classname, email, parentemail } = req.body;
    
    if (!studentid || !name || !department || !section || !classname) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    
    db.run(
        "INSERT INTO students (studentid, name, department, section, classname, email, parentemail) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [studentid, name, department, section, classname, email || '', parentemail || ''],
        function (err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ id: this.lastID });
        }
    );
});

app.put("/api/students/:id", (req, res) => {
    const { name, department, section, classname, email, parentemail } = req.body;
    
    db.run(
        "UPDATE students SET name=?, department=?, section=?, classname=?, email=?, parentemail=? WHERE id=?",
        [name || '', department || '', section || '', classname || '', email || '', parentemail || '', req.params.id],
        function (err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ updated: this.changes });
        }
    );
});

app.delete('/api/students/:id', (req, res) => {
  db.run(`DELETE FROM students WHERE id=?`, [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

// -------------------- DEPARTMENTS --------------------
app.get('/api/departments', (req, res) => {
  db.all('SELECT * FROM departments', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows.map(row => ({
      ...row,
      sections: row.sections ? JSON.parse(row.sections) : []
    })));
  });
});

app.post('/api/departments', (req, res) => {
  const { name, code, head, sections } = req.body;
  db.run(
    `INSERT INTO departments (name, code, head, sections) VALUES (?, ?, ?, ?)`,
    [name, code, head, JSON.stringify(sections || ['A', 'B'])],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

app.put('/api/departments/:id', (req, res) => {
  const { name, code, head, sections } = req.body;
  db.run(
    `UPDATE departments SET name=?, code=?, head=?, sections=? WHERE id=?`,
    [name, code, head, JSON.stringify(sections || []), req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ updated: this.changes });
    }
  );
});

app.delete('/api/departments/:id', (req, res) => {
  db.run(`DELETE FROM departments WHERE id=?`, [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

// -------------------- SETTINGS --------------------
app.get('/api/settings', (req, res) => {
  db.get('SELECT * FROM settings WHERE id=1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(row || { attendancethreshold: 75 });
  });
});

app.put('/api/settings', (req, res) => {
  const { attendancethreshold } = req.body;
  db.run(
    `UPDATE settings SET attendancethreshold=? WHERE id=1`,
    [attendancethreshold],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ updated: this.changes });
    }
  );
});

// -------------------- ATTENDANCE --------------------
app.post('/api/attendance', (req, res) => {
  const { records } = req.body;
  if (!records || records.length === 0)
    return res.status(400).json({ error: 'No attendance records provided.' });

  const stmt = db.prepare(`INSERT INTO attendance (studentid, date, status) VALUES (?, ?, ?)`);
  let errorOccurred = false;
  
  records.forEach(r => {
    stmt.run(r.studentid, r.date, r.status, (err) => {
      if (err) errorOccurred = true;
    });
  });
  
  stmt.finalize(err => {
    if (err || errorOccurred) 
      return res.status(500).json({ error: err ? err.message : 'Error inserting attendance records' });
    res.json({ message: 'Attendance records inserted successfully.' });
  });
});

// -------------------- REPORT --------------------
app.get('/api/report', (req, res) => {
  const { startDate, endDate } = req.query;
  if (!startDate || !endDate)
    return res.status(400).json({ error: 'Start and end dates are required.' });

  const sql = `
    SELECT s.name, s.studentid,
           SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS presents,
           COUNT(a.id) AS total
    FROM attendance a
    JOIN students s ON s.studentid = a.studentid
    WHERE a.date BETWEEN ? AND ?
    GROUP BY s.studentid
    ORDER BY s.name
  `;

  db.all(sql, [startDate, endDate], (err, rows) => {
    if (err) {
      console.error('❌ Report Error:', err);
      return res.status(500).json({ error: 'Failed to generate report.' });
    }
    res.json(rows);
  });
});

// -------------------- ALERTS --------------------
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'ashut1122p@gmail.com',
    pass: 'utag mids byyb zigh'
  }
});

app.post('/api/alerts', async (req, res) => {
  const { alerts } = req.body;
  if (!alerts || alerts.length === 0) {
    return res.status(400).json({ error: 'No alert data provided.' });
  }

  let sentCount = 0;
  try {
    for (const student of alerts) {
      const recipients = [];
      if (student.email) recipients.push(student.email);
      if (student.parentemail) recipients.push(student.parentemail);

      if (recipients.length === 0) {
        console.log(`⚠️ No email recipient for ${student.name}. Skipping alert.`);
        continue;
      }

      const emailList = recipients.join(', ');
      
      const mailOptions = {
        from: '"College Attendance System" <ashut1122p@gmail.com>',
        to: emailList,
        subject: `⚠️ Attendance Alert: ${student.name} - ${student.percentage}%`,
        text: `Hello,

This is an attendance alert from your institution for ${student.name} (Student ID: ${student.id}).

Their current attendance percentage is ${student.percentage}%, which is below the required ${student.requiredPercentage || 75}% threshold.

Please make sure to improve attendance to avoid further action.

- Attendance Management System`
      };

      await transporter.sendMail(mailOptions);
      console.log(`📧 Sent alert email to ${emailList}`);
      sentCount++;
    }

    res.json({ message: `Successfully attempted to send ${sentCount} alert emails.` });
  } catch (error) {
    console.error('❌ Email sending error:', error);
    res.status(500).json({ error: 'Failed to send some or all emails. Check server log for details.' });
  }
});

// -------------------- SERVE FRONTEND --------------------
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// -------------------- ERROR HANDLER --------------------
app.use((err, req, res, next) => {
  console.error('❌ Server Error:', err.stack);
  res.status(500).send('Internal Server Error');
});

// -------------------- START SERVER --------------------
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));