const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 5501;

// Middleware
app.use(bodyParser.json());
app.use(express.static('.'));

// Initialize database
const db = new sqlite3.Database('sales.db');

// Create tables
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS menu_options (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        menu_item_id INTEGER,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items (id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        menu_item_id INTEGER,
        menu_item_name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        base_price REAL NOT NULL,
        options TEXT,
        options_price REAL DEFAULT 0,
        total_price REAL NOT NULL,
        notes TEXT,
        additional_charge REAL DEFAULT 0,
        additional_charge_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items (id)
    )`);

    // Insert your exact menu data if tables are empty
    db.get("SELECT COUNT(*) as count FROM menu_items", (err, row) => {
        if (row.count === 0) {
            // Insert main menu items
            const menuItems = [
                { name: 'Ayam Penyet', price: 20000 },
                { name: '3T', price: 15000 },
                { name: 'Nasi goreng', price: 15000 },
                { name: 'Bakmi jawa goreng', price: 15000 },
                { name: 'Bakmi jawa nyemek', price: 15000 },
                { name: 'Bakmi jawa kuah', price: 15000 },
                { name: 'Soto Gading', price: 15000 },
                { name: 'Sup Ayam', price: 15000 },
                { name: 'Nasi campur', price: 0 }, // Manual input
                { name: 'Nasi', price: 5000 } // Standalone
            ];

            const stmt = db.prepare("INSERT INTO menu_items (name, price) VALUES (?, ?)");
            menuItems.forEach(item => {
                stmt.run(item.name, item.price);
            });
            stmt.finalize();
        }
    });

    // Always check and insert/update options (separate from menu items check)
    setTimeout(() => {
        insertOrUpdateOptions();
    }, 1000);
});

// Function to insert or update options
function insertOrUpdateOptions() {
    // Clear existing options and re-insert correct ones
    db.run("DELETE FROM menu_options", [], (err) => {
        if (err) {
            console.error('Error clearing options:', err);
            return;
        }

        // Add "Pakai Nasi" option for Ayam Penyet and 3T
        db.all("SELECT id, name FROM menu_items WHERE name IN ('Ayam Penyet', '3T')", (err, rows) => {
            if (rows && rows.length > 0) {
                const optionStmt = db.prepare("INSERT INTO menu_options (menu_item_id, name, price) VALUES (?, ?, ?)");
                rows.forEach(row => {
                    optionStmt.run(row.id, 'Pakai Nasi', 5000);
                });
                optionStmt.finalize();
            }
        });

        // Add "Tambah Telur" option for Nasi goreng
        db.get("SELECT id FROM menu_items WHERE name = 'Nasi goreng'", (err, row) => {
            if (row) {
                const stmt = db.prepare("INSERT INTO menu_options (menu_item_id, name, price) VALUES (?, ?, ?)");
                stmt.run(row.id, 'Tambah Telur', 5000);
                stmt.finalize();
            }
        });

        // Add "Spesial" option for Bakmi Jawa varieties
        db.all("SELECT id FROM menu_items WHERE name IN ('Bakmi jawa goreng', 'Bakmi jawa nyemek', 'Bakmi jawa kuah')", (err, rows) => {
            if (rows && rows.length > 0) {
                const stmt = db.prepare("INSERT INTO menu_options (menu_item_id, name, price) VALUES (?, ?, ?)");
                rows.forEach(row => {
                    stmt.run(row.id, 'Spesial', 5000);
                });
                stmt.finalize();
            }
        });

        // Add "Pakai Nasi" option for Soto Gading and Sup Ayam
        db.all("SELECT id, name FROM menu_items WHERE name IN ('Soto Gading', 'Sup Ayam')", (err, rows) => {
            if (rows && rows.length > 0) {
                const optionStmt = db.prepare("INSERT INTO menu_options (menu_item_id, name, price) VALUES (?, ?, ?)");
                rows.forEach(row => {
                    optionStmt.run(row.id, 'Pakai Nasi', 5000);
                });
                optionStmt.finalize();
            }
        });
    });
}

// API Routes
app.get('/api/menu', (req, res) => {
    db.all(`
        SELECT mi.*, 
               json_group_array(
                   json_object('id', mo.id, 'name', mo.name, 'price', mo.price)
               ) as options
        FROM menu_items mi
        LEFT JOIN menu_options mo ON mi.id = mo.menu_item_id
        GROUP BY mi.id
    `, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        // Parse options JSON and filter out null values
        const menuItems = rows.map(item => {
            try {
                const options = JSON.parse(item.options);
                const validOptions = options.filter(opt => opt.id !== null);
                return { ...item, options: validOptions };
            } catch (e) {
                return { ...item, options: [] };
            }
        });
        
        res.json(menuItems);
    });
});

app.post('/api/sales', (req, res) => {
    const { menu_item_id, menu_item_name, quantity, base_price, options, options_price, total_price, notes, additional_charge, additional_charge_notes, order_date } = req.body;
    
    const stmt = db.prepare(`
        INSERT INTO sales (menu_item_id, menu_item_name, quantity, base_price, options, options_price, total_price, notes, additional_charge, additional_charge_notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime(?))
    `);
    
    // Use the order_date if provided, otherwise use current timestamp
    const createdAt = order_date ? `${order_date} ${new Date().toTimeString().split(' ')[0]}` : 'now';
    
    stmt.run([
        menu_item_id,
        menu_item_name,
        quantity,
        base_price,
        JSON.stringify(options),
        options_price,
        total_price,
        notes,
        additional_charge || 0,
        additional_charge_notes || '',
        createdAt
    ], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID, message: 'Sale logged successfully' });
    });
    
    stmt.finalize();
});

// Add DELETE route for sales
app.delete('/api/sales/:id', (req, res) => {
    const { id } = req.params;
    
    db.run('DELETE FROM sales WHERE id = ?', [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (this.changes === 0) {
            res.status(404).json({ error: 'Sale not found' });
            return;
        }
        
        res.json({ message: 'Sale deleted successfully' });
    });
});

app.get('/api/sales/summary', (req, res) => {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    
    db.get(`
        SELECT 
            SUM(quantity) as totalQuantity,
            SUM(total_price) as totalRevenue,
            COUNT(*) as totalTransactions
        FROM sales 
        WHERE DATE(created_at) = DATE(?)
    `, [date], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(row || { totalQuantity: 0, totalRevenue: 0, totalTransactions: 0 });
    });
});

// New endpoint for menu details report
app.get('/api/sales/menu-details', (req, res) => {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    
    db.all(`
        SELECT 
            menu_item_name,
            SUM(quantity) as total_quantity,
            SUM(total_price) as total_revenue,
            COUNT(*) as order_count
        FROM sales 
        WHERE DATE(created_at) = DATE(?)
        GROUP BY menu_item_name
        ORDER BY total_revenue DESC
    `, [date], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.get('/api/sales/history', (req, res) => {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    
    db.all(`
        SELECT * FROM sales 
        WHERE DATE(created_at) = DATE(?)
        ORDER BY created_at DESC
        LIMIT 100
    `, [date], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Serve the report page
app.get('/report', (req, res) => {
    res.sendFile(path.join(__dirname, 'sales-report.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    db.close((err) => {
        if (err) {
            console.error(err.message);
        }
        console.log('Database connection closed.');
        process.exit(0);
    });
});